from collections import Counter

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session, joinedload

from app.api.deps import require_admin
from app.core.config import get_settings
from app.database.session import get_db
from app.models.ai import AIAnalysis, ApprovalRequest
from app.models.knowledge import KnowledgeDocument
from app.models.ticket import Ticket
from app.models.user import User
from app.schemas.dashboard import (
    AIRecommendationItem,
    CategoryCount,
    DashboardStatsResponse,
    PriorityCount,
)
from app.services.rag_service import rag_service
from app.services.ticket_service import serialize_approval, serialize_ticket

router = APIRouter(prefix="/dashboard", tags=["Dashboard"])


@router.get("/stats", response_model=DashboardStatsResponse)
def get_dashboard_stats(
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    settings = get_settings()
    tickets = (
        db.query(Ticket)
        .options(
            joinedload(Ticket.customer),
            joinedload(Ticket.assignee),
            joinedload(Ticket.ai_analysis),
            joinedload(Ticket.approval_requests),
        )
        .order_by(Ticket.created_at.desc())
        .all()
    )

    total_tickets = len(tickets)
    open_tickets = sum(1 for t in tickets if t.status == "open")
    in_progress_tickets = sum(1 for t in tickets if t.status == "in_progress")
    pending_approval_tickets = sum(1 for t in tickets if t.status == "pending_approval")
    resolved_tickets = sum(1 for t in tickets if t.status in ("resolved", "closed"))
    high_priority_tickets = sum(1 for t in tickets if t.priority in ("high", "urgent"))

    cat_counter = Counter(t.category for t in tickets)
    category_distribution = [
        CategoryCount(category=cat, count=cnt)
        for cat, cnt in cat_counter.most_common()
    ]

    prio_order = ["urgent", "high", "medium", "low"]
    prio_counter = Counter(t.priority for t in tickets)
    priority_distribution = [
        PriorityCount(priority=p, count=prio_counter.get(p, 0))
        for p in prio_order
    ]

    recent_tickets = [serialize_ticket(t) for t in tickets[:6]]

    ai_recommendations = []
    for t in tickets:
        if t.ai_analysis:
            a: AIAnalysis = t.ai_analysis
            ai_recommendations.append(
                AIRecommendationItem(
                    ticket_id=t.id,
                    ticket_number=t.ticket_number,
                    subject=t.subject,
                    predicted_category=a.predicted_category,
                    sentiment=a.sentiment,
                    urgency=a.urgency,
                    recommended_priority=a.recommended_priority,
                    issue_summary=a.issue_summary,
                    suggested_resolution=a.suggested_resolution,
                    recommended_action=a.recommended_action,
                    needs_more_info=a.needs_more_info,
                    used_fallback=a.used_fallback,
                    status=t.status,
                )
            )
        if len(ai_recommendations) >= 6:
            break

    pending_approvals_rows = (
        db.query(ApprovalRequest)
        .options(
            joinedload(ApprovalRequest.ticket),
            joinedload(ApprovalRequest.reviewed_by),
        )
        .filter(ApprovalRequest.status == "pending")
        .order_by(ApprovalRequest.created_at.desc())
        .all()
    )

    doc_count = db.query(KnowledgeDocument).count()

    return DashboardStatsResponse(
        total_tickets=total_tickets,
        open_tickets=open_tickets,
        in_progress_tickets=in_progress_tickets,
        pending_approval_tickets=pending_approval_tickets,
        resolved_tickets=resolved_tickets,
        high_priority_tickets=high_priority_tickets,
        pending_approvals=len(pending_approvals_rows),
        knowledge_documents=doc_count,
        category_distribution=category_distribution,
        priority_distribution=priority_distribution,
        recent_tickets=recent_tickets,
        ai_recommendations=ai_recommendations,
        pending_approval_items=[serialize_approval(a) for a in pending_approvals_rows[:6]],
        ai_engine_status={
            "gemini_configured": settings.has_gemini_key,
            "llm_mode": f"Gemini ({settings.gemini_model})" if settings.has_gemini_key else "Deterministic Fallback",
            "embedding_backend": rag_service.embedding_backend,
            "vector_store": "ChromaDB (Persistent)",
            "workflow_engine": "LangGraph (7-Node StateGraph)",
        },
    )
