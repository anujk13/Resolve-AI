from datetime import datetime
from typing import List, Optional

from pydantic import BaseModel, ConfigDict, Field

from app.schemas.ai import RAGSourceSchema


class KnowledgeDocumentCreate(BaseModel):
    title: str = Field(..., min_length=2, max_length=200)
    category: str = Field(default="Policies", min_length=2, max_length=80)
    content: str = Field(..., min_length=20, max_length=100000)


class KnowledgeDocumentResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str
    filename: str
    category: str
    content_type: str
    chunk_count: int
    is_seeded: bool
    uploaded_by_id: Optional[int] = None
    preview: str = ""
    created_at: datetime
    updated_at: datetime


class KnowledgeDocumentDetailResponse(KnowledgeDocumentResponse):
    content: str


class ChatMessageInput(BaseModel):
    role: str
    content: str


class ChatRequest(BaseModel):
    message: str = Field(..., min_length=2, max_length=2000)
    history: List[ChatMessageInput] = Field(default_factory=list)


class ChatResponse(BaseModel):
    answer: str
    sources: List[RAGSourceSchema] = Field(default_factory=list)
    sufficient_context: bool
    used_fallback: bool
    model_name: str
