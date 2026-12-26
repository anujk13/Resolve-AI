"""RAG Knowledge Base Service: extraction, chunking, embeddings, ChromaDB vector search."""

import hashlib
import io
import logging
import math
import re
from typing import Any, Dict, List, Optional, Tuple

from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models.knowledge import KnowledgeDocument
from app.schemas.ai import RAGSourceSchema
from app.services.seed_data import SEED_DOCUMENTS

logger = logging.getLogger(__name__)

COLLECTION_NAME = "resolveai_knowledge"
STOPWORDS = {
    "a", "an", "the", "is", "are", "was", "were", "be", "been", "being",
    "in", "on", "at", "to", "for", "of", "with", "by", "from", "as", "or",
    "and", "but", "if", "so", "do", "does", "did", "can", "could", "will",
    "would", "should", "may", "might", "my", "your", "our", "their", "this",
    "that", "these", "those", "it", "its", "what", "how", "when", "where",
    "who", "which", "about", "into", "up", "out", "i", "we", "you", "me",
}


class LocalHashEmbeddingFunction:
    """Deterministic local embedding function used ONLY if SentenceTransformers cannot load offline.

    Uses signed feature hashing over normalized words and character bigrams into a 384-dim unit vector
    so ChromaDB cosine similarity continues to work cleanly offline without inventing matches.
    """

    dim = 384

    def name(self) -> str:
        return "resolveai_local_hash_384"

    def _embed_text(self, text: str) -> List[float]:
        vec = [0.0] * self.dim
        tokens = [t for t in re.findall(r"[a-z0-9]{2,}", (text or "").lower()) if t not in STOPWORDS]
        features = list(tokens)
        # Add simple prefix stems (helps refund/refunded/refunds, ship/shipping/shipped match)
        for tok in tokens:
            if len(tok) >= 5:
                features.append(tok[:5])
        # Add word bigrams for phrase matching
        for i in range(len(tokens) - 1):
            features.append(f"{tokens[i]}_{tokens[i + 1]}")

        for feat in features:
            digest = hashlib.blake2b(feat.encode("utf-8"), digest_size=8).digest()
            idx = int.from_bytes(digest[:4], "little") % self.dim
            sign = 1.0 if (digest[4] & 1) == 0 else -1.0
            vec[idx] += sign

        norm = math.sqrt(sum(v * v for v in vec)) or 1.0
        return [v / norm for v in vec]

    def __call__(self, input: List[str]) -> List[List[float]]:
        return [self._embed_text(t) for t in input]


def _is_hf_model_cached(model_name: str) -> bool:
    """Fast filesystem check to avoid slow PyTorch/Transformers import if model is not cached locally."""
    import os
    from pathlib import Path

    if os.path.isdir(model_name):
        return True
    slug = model_name if "/" in model_name else f"sentence-transformers/{model_name}"
    cache_dir_name = "models--" + slug.replace("/", "--")
    roots = [
        os.environ.get("HF_HUB_CACHE"),
        os.environ.get("HUGGINGFACE_HUB_CACHE"),
        os.path.join(os.path.expanduser("~"), ".cache", "huggingface", "hub"),
        os.path.join(os.path.expanduser("~"), ".cache", "torch", "sentence_transformers"),
    ]
    for root in roots:
        if not root:
            continue
        candidate = Path(root) / cache_dir_name
        if candidate.is_dir():
            return True
    return False


class SentenceTransformerEmbeddingAdapter:
    """Adapter around SentenceTransformers compatible with ChromaDB EmbeddingFunction interface."""

    def __init__(self, model_name: str, local_only: bool = True):
        from sentence_transformers import SentenceTransformer

        self.model_name = model_name
        self._model = SentenceTransformer(model_name, local_files_only=local_only)

    def name(self) -> str:
        return f"sentence_transformers_{self.model_name}"

    def __call__(self, input: List[str]) -> List[List[float]]:
        embeddings = self._model.encode(input, normalize_embeddings=True)
        return embeddings.tolist()


class RAGService:
    def __init__(self):
        self._client = None
        self._collection = None
        self._embedding_fn = None
        self._embedding_backend = "uninitialized"

    def _init_vector_store(self) -> None:
        if self._collection is not None:
            return

        settings = get_settings()
        try:
            import chromadb

            self._client = chromadb.PersistentClient(path=settings.chroma_persist_dir)
        except Exception as exc:
            logger.error("Failed to initialize ChromaDB PersistentClient: %s", exc)
            raise

        # Prefer SentenceTransformers if installed & cached; otherwise use fast local hash embeddings
        if self._embedding_fn is None:
            if settings.embedding_local_only and not _is_hf_model_cached(settings.embedding_model):
                logger.info(
                    "SentenceTransformer model '%s' not cached locally (EMBEDDING_LOCAL_ONLY=true). "
                    "Using fast local hash embeddings in ChromaDB.",
                    settings.embedding_model,
                )
                self._embedding_fn = LocalHashEmbeddingFunction()
                self._embedding_backend = "local-hash-fallback"
            else:
                try:
                    self._embedding_fn = SentenceTransformerEmbeddingAdapter(
                        settings.embedding_model,
                        local_only=settings.embedding_local_only,
                    )
                    self._embedding_backend = f"sentence-transformers:{settings.embedding_model}"
                    logger.info("Using SentenceTransformer embeddings: %s", settings.embedding_model)
                except ImportError:
                    logger.info(
                        "sentence-transformers is not installed. Using fast local hash embeddings in ChromaDB."
                    )
                    self._embedding_fn = LocalHashEmbeddingFunction()
                    self._embedding_backend = "local-hash-fallback"
                except Exception as exc:
                    logger.warning(
                        "SentenceTransformer '%s' unavailable (%s). Falling back to local hash embeddings.",
                        settings.embedding_model,
                        exc,
                    )
                    self._embedding_fn = LocalHashEmbeddingFunction()
                    self._embedding_backend = "local-hash-fallback"

        collection_name = (
            COLLECTION_NAME
            if self._embedding_backend.startswith("sentence-transformers")
            else f"{COLLECTION_NAME}_local"
        )
        self._collection = self._client.get_or_create_collection(
            name=collection_name,
            metadata={"hnsw:space": "cosine"},
        )

    @property
    def embedding_backend(self) -> str:
        return self._embedding_backend

    @staticmethod
    def extract_text(filename: str, raw_bytes: bytes) -> Tuple[str, str]:
        lower = (filename or "").lower()
        if lower.endswith(".pdf"):
            try:
                from pypdf import PdfReader

                reader = PdfReader(io.BytesIO(raw_bytes))
                pages = [page.extract_text() or "" for page in reader.pages]
                text = "\n\n".join(p.strip() for p in pages if p.strip())
                if not text:
                    raise ValueError("PDF contained no extractable text.")
                return text, "application/pdf"
            except Exception as exc:
                raise ValueError(f"Could not extract text from PDF: {exc}") from exc

        try:
            text = raw_bytes.decode("utf-8")
        except UnicodeDecodeError:
            text = raw_bytes.decode("latin-1", errors="ignore")

        content_type = "text/markdown" if lower.endswith(".md") else "text/plain"
        if lower.endswith(".csv"):
            content_type = "text/csv"
        elif lower.endswith(".json"):
            content_type = "application/json"
        return text.strip(), content_type

    @staticmethod
    def chunk_text(text: str, chunk_size: int = 650, chunk_overlap: int = 100) -> List[str]:
        cleaned = (text or "").strip()
        if not cleaned:
            return []
        try:
            from langchain_text_splitters import RecursiveCharacterTextSplitter

            splitter = RecursiveCharacterTextSplitter(
                chunk_size=chunk_size,
                chunk_overlap=chunk_overlap,
                separators=["\n## ", "\n# ", "\n\n", "\n", ". ", " "],
            )
            chunks = [c.strip() for c in splitter.split_text(cleaned) if c.strip()]
            return chunks or [cleaned]
        except Exception:
            chunks = []
            step = max(1, chunk_size - chunk_overlap)
            for i in range(0, len(cleaned), step):
                part = cleaned[i : i + chunk_size].strip()
                if part:
                    chunks.append(part)
            return chunks

    def index_document(self, doc: KnowledgeDocument) -> int:
        self._init_vector_store()
        self.delete_document_chunks(doc.id)

        chunks = self.chunk_text(doc.content)
        if not chunks:
            return 0

        ids = [f"doc_{doc.id}_chunk_{i}" for i in range(len(chunks))]
        metadatas = [
            {
                "document_id": int(doc.id),
                "title": doc.title,
                "filename": doc.filename,
                "category": doc.category,
                "chunk_index": i,
            }
            for i in range(len(chunks))
        ]
        # Embed explicitly with active embedding function
        embeddings = self._embedding_fn(chunks)
        self._collection.upsert(
            ids=ids,
            documents=chunks,
            metadatas=metadatas,
            embeddings=embeddings,
        )
        return len(chunks)

    def delete_document_chunks(self, document_id: int) -> None:
        self._init_vector_store()
        try:
            self._collection.delete(where={"document_id": int(document_id)})
        except Exception as exc:
            logger.debug("No existing chunks deleted for doc %s: %s", document_id, exc)

    def retrieve(
        self,
        query: str,
        top_k: Optional[int] = None,
        min_score: Optional[float] = None,
    ) -> Tuple[List[RAGSourceSchema], bool]:
        """Semantic search over ChromaDB.

        Returns (sources, sufficient_context). Never fabricates citations.
        """
        settings = get_settings()
        self._init_vector_store()

        count = self._collection.count()
        if count == 0 or not (query or "").strip():
            return [], False

        k = min(top_k or settings.rag_top_k, count)
        threshold = min_score if min_score is not None else settings.rag_relevance_threshold
        # Slightly lower threshold for local hash fallback because lexical hashing has smaller cosine values
        if self._embedding_backend == "local-hash-fallback" and min_score is None:
            threshold = 0.16

        query_embedding = self._embedding_fn([query])
        results = self._collection.query(
            query_embeddings=query_embedding,
            n_results=k,
            include=["documents", "metadatas", "distances"],
        )

        docs = (results.get("documents") or [[]])[0]
        metas = (results.get("metadatas") or [[]])[0]
        dists = (results.get("distances") or [[]])[0]

        sources: List[RAGSourceSchema] = []
        for doc_text, meta, dist in zip(docs, metas, dists):
            # Chroma cosine distance is in [0, 2]; similarity ~= 1 - dist
            score = max(0.0, min(1.0, 1.0 - float(dist)))
            if score < threshold:
                continue
            snippet = doc_text.strip()
            if len(snippet) > 520:
                snippet = snippet[:517].rstrip() + "..."
            sources.append(
                RAGSourceSchema(
                    document_id=int(meta.get("document_id")) if meta.get("document_id") is not None else None,
                    title=str(meta.get("title", "Policy Document")),
                    filename=str(meta.get("filename", "unknown")),
                    category=str(meta.get("category", "General")),
                    snippet=snippet,
                    score=round(score, 3),
                )
            )

        sufficient = len(sources) > 0 and sources[0].score >= threshold
        return sources, sufficient

    def ensure_seeded_and_indexed(self, db: Session) -> None:
        existing_count = db.query(KnowledgeDocument).count()
        if existing_count == 0:
            for item in SEED_DOCUMENTS:
                doc = KnowledgeDocument(
                    title=item["title"],
                    filename=item["filename"],
                    category=item["category"],
                    content_type="text/markdown",
                    content=item["content"],
                    is_seeded=True,
                )
                db.add(doc)
                db.flush()
                doc.chunk_count = self.index_document(doc)
            db.commit()
            logger.info("Seeded and indexed %d policy documents.", len(SEED_DOCUMENTS))
        else:
            # Make sure ChromaDB collection is synchronized if chroma_data was cleared
            self._init_vector_store()
            if self._collection.count() == 0:
                docs = db.query(KnowledgeDocument).all()
                for doc in docs:
                    doc.chunk_count = self.index_document(doc)
                db.commit()
                logger.info("Re-indexed %d existing policy documents into ChromaDB.", len(docs))


rag_service = RAGService()
