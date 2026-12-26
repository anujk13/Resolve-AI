from fastapi import APIRouter, Depends

from app.api.deps import get_current_user
from app.models.user import User
from app.schemas.knowledge import ChatRequest, ChatResponse
from app.services.ai_service import generate_rag_answer
from app.services.rag_service import rag_service

router = APIRouter(prefix="/chat", tags=["AI Knowledge Assistant"])


@router.post("/ask", response_model=ChatResponse)
def ask_assistant(
    payload: ChatRequest,
    _user: User = Depends(get_current_user),
):
    question = payload.message.strip()
    sources, sufficient_context = rag_service.retrieve(query=question)
    answer, used_fallback, model_name = generate_rag_answer(
        question=question,
        sources=sources,
        sufficient_context=sufficient_context,
    )
    return ChatResponse(
        answer=answer,
        sources=sources if sufficient_context else [],
        sufficient_context=sufficient_context,
        used_fallback=used_fallback,
        model_name=model_name,
    )
