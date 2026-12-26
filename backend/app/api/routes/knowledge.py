import os
import re
from typing import List

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, require_admin
from app.core.config import get_settings
from app.database.session import get_db
from app.models.knowledge import KnowledgeDocument
from app.models.user import User
from app.schemas.knowledge import (
    KnowledgeDocumentCreate,
    KnowledgeDocumentDetailResponse,
    KnowledgeDocumentResponse,
)
from app.services.rag_service import rag_service

router = APIRouter(prefix="/knowledge", tags=["Knowledge Base"])

ALLOWED_EXTENSIONS = {".txt", ".md", ".pdf", ".csv", ".json"}
MAX_UPLOAD_BYTES = 5 * 1024 * 1024  # 5 MB


def _serialize_doc(doc: KnowledgeDocument) -> KnowledgeDocumentResponse:
    preview = re.sub(r"\s+", " ", (doc.content or "").strip())
    if len(preview) > 200:
        preview = preview[:197].rstrip() + "..."
    return KnowledgeDocumentResponse(
        id=doc.id,
        title=doc.title,
        filename=doc.filename,
        category=doc.category,
        content_type=doc.content_type,
        chunk_count=doc.chunk_count,
        is_seeded=doc.is_seeded,
        uploaded_by_id=doc.uploaded_by_id,
        preview=preview,
        created_at=doc.created_at,
        updated_at=doc.updated_at,
    )


@router.get("", response_model=List[KnowledgeDocumentResponse])
def list_documents(
    _user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    docs = db.query(KnowledgeDocument).order_by(KnowledgeDocument.created_at.desc()).all()
    return [_serialize_doc(d) for d in docs]


@router.get("/{doc_id}", response_model=KnowledgeDocumentDetailResponse)
def get_document(
    doc_id: int,
    _user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    doc = db.query(KnowledgeDocument).filter(KnowledgeDocument.id == doc_id).first()
    if not doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found.")
    base = _serialize_doc(doc)
    return KnowledgeDocumentDetailResponse(**base.model_dump(), content=doc.content)


@router.post("/text", response_model=KnowledgeDocumentResponse, status_code=status.HTTP_201_CREATED)
def create_text_document(
    payload: KnowledgeDocumentCreate,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    slug = re.sub(r"[^a-z0-9]+", "_", payload.title.lower()).strip("_") or "policy"
    doc = KnowledgeDocument(
        title=payload.title.strip(),
        filename=f"{slug}.md",
        category=payload.category.strip(),
        content_type="text/markdown",
        content=payload.content.strip(),
        is_seeded=False,
        uploaded_by_id=admin.id,
    )
    db.add(doc)
    db.flush()
    doc.chunk_count = rag_service.index_document(doc)
    db.commit()
    db.refresh(doc)
    return _serialize_doc(doc)


@router.post("/upload", response_model=KnowledgeDocumentResponse, status_code=status.HTTP_201_CREATED)
async def upload_document(
    file: UploadFile = File(...),
    title: str = Form(default=""),
    category: str = Form(default="Policies"),
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    filename = os.path.basename(file.filename or "document.txt")
    _, ext = os.path.splitext(filename.lower())
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unsupported file type '{ext}'. Allowed: {', '.join(sorted(ALLOWED_EXTENSIONS))}",
        )

    raw_bytes = await file.read()
    if not raw_bytes:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Uploaded file is empty.")
    if len(raw_bytes) > MAX_UPLOAD_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail="File size exceeds the 5 MB limit.",
        )

    try:
        text_content, content_type = rag_service.extract_text(filename, raw_bytes)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    if len(text_content.strip()) < 10:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Document does not contain enough readable text to index.",
        )

    # Save copy in uploads directory safely
    settings = get_settings()
    safe_name = re.sub(r"[^a-zA-Z0-9._-]", "_", filename)
    save_path = os.path.join(settings.upload_dir, safe_name)
    with open(save_path, "wb") as f:
        f.write(raw_bytes)

    doc_title = title.strip() or os.path.splitext(filename)[0].replace("_", " ").replace("-", " ").title()
    doc = KnowledgeDocument(
        title=doc_title[:200],
        filename=filename,
        category=(category.strip() or "Policies")[:80],
        content_type=content_type,
        content=text_content,
        is_seeded=False,
        uploaded_by_id=admin.id,
    )
    db.add(doc)
    db.flush()
    doc.chunk_count = rag_service.index_document(doc)
    db.commit()
    db.refresh(doc)
    return _serialize_doc(doc)


@router.delete("/{doc_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_document(
    doc_id: int,
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    doc = db.query(KnowledgeDocument).filter(KnowledgeDocument.id == doc_id).first()
    if not doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found.")
    rag_service.delete_document_chunks(doc.id)
    db.delete(doc)
    db.commit()
    return None
