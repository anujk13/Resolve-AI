"""Serialization and business logic helpers for tickets."""

import json
from typing import Any, Dict, List, Optional

from sqlalchemy.orm import Session

from app.models.ai import AIAnalysis, ApprovalRequest
from app.models.ticket import Ticket, TicketMessage
from app.models.user import User
from app.schemas.ai import RAGSourceSchema, WorkflowStepSchema
from app.schemas.auth import AdminUserBrief
from app.schemas.ticket import (
    AIAnalysisResponse,
    ApprovalRequestResponse,
    TicketDetailResponse,
    TicketMessageResponse,
    TicketResponse,
)


def generate_ticket_number(db: Session) -> str:
    last = db.query(Ticket).order_by(Ticket.id.desc()).first()
    next_num = (1000 + last.id + 1) if last else 1001
    return f"RAI-{next_num}"


def _safe_json_loads(raw: Optional[str], default: Any) -> Any:
    if not raw:
        return default
    try:
        return json.loads(raw)
    except (json.JSONDecodeError, TypeError):
        return default


def serialize_analysis(analysis: Optional[AIAnalysis]) -> Optional[AIAnalysisResponse]:
    if not analysis:
        return None
    trace_raw = _safe_json_loads(analysis.workflow_trace_json, [])
    sources_raw = _safe_json_loads(analysis.rag_sources_json, [])
    order_ctx = _safe_json_loads(analysis.order_context_json, None)
    refund_ctx = _safe_json_loads(analysis.refund_eligibility_json, None)

    return AIAnalysisResponse(
        id=analysis.id,
        ticket_id=analysis.ticket_id,
        predicted_category=analysis.predicted_category,
        sentiment=analysis.sentiment,
        urgency=analysis.urgency,
        recommended_priority=analysis.recommended_priority,
        issue_summary=analysis.issue_summary,
        suggested_resolution=analysis.suggested_resolution,
        confidence=analysis.confidence,
        used_fallback=analysis.used_fallback,
        model_name=analysis.model_name,
        needs_more_info=analysis.needs_more_info,
        follow_up_question=analysis.follow_up_question,
        recommended_action=analysis.recommended_action,
        workflow_trace=[WorkflowStepSchema.model_validate(s) for s in trace_raw],
        rag_sources=[RAGSourceSchema.model_validate(s) for s in sources_raw],
        order_context=order_ctx,
        refund_eligibility=refund_ctx,
        created_at=analysis.created_at,
        updated_at=analysis.updated_at,
    )


def serialize_approval(approval: ApprovalRequest) -> ApprovalRequestResponse:
    return ApprovalRequestResponse(
        id=approval.id,
        ticket_id=approval.ticket_id,
        ticket_number=approval.ticket.ticket_number if approval.ticket else None,
        ticket_subject=approval.ticket.subject if approval.ticket else None,
        action_type=approval.action_type,
        status=approval.status,
        requested_amount=approval.requested_amount,
        reason=approval.reason,
        ai_recommendation=approval.ai_recommendation,
        order_id=approval.order_id,
        reviewed_by_id=approval.reviewed_by_id,
        reviewed_by_name=approval.reviewed_by.full_name if approval.reviewed_by else None,
        review_notes=approval.review_notes,
        created_at=approval.created_at,
        reviewed_at=approval.reviewed_at,
    )


def serialize_message(msg: TicketMessage) -> TicketMessageResponse:
    sender_name = None
    if msg.sender_role == "ai":
        sender_name = "ResolveAI Assistant"
    elif msg.sender_role == "system":
        sender_name = "System"
    elif msg.sender:
        sender_name = msg.sender.full_name

    return TicketMessageResponse(
        id=msg.id,
        ticket_id=msg.ticket_id,
        sender_id=msg.sender_id,
        sender_role=msg.sender_role,
        sender_name=sender_name,
        body=msg.body,
        is_internal=msg.is_internal,
        created_at=msg.created_at,
    )


def serialize_ticket(ticket: Ticket) -> TicketResponse:
    pending_count = sum(1 for a in (ticket.approval_requests or []) if a.status == "pending")
    return TicketResponse(
        id=ticket.id,
        ticket_number=ticket.ticket_number,
        user_id=ticket.user_id,
        customer=AdminUserBrief.model_validate(ticket.customer),
        assigned_to_id=ticket.assigned_to_id,
        assignee=AdminUserBrief.model_validate(ticket.assignee) if ticket.assignee else None,
        subject=ticket.subject,
        description=ticket.description,
        category=ticket.category,
        status=ticket.status,
        priority=ticket.priority,
        order_id=ticket.order_id,
        resolution_summary=ticket.resolution_summary,
        created_at=ticket.created_at,
        updated_at=ticket.updated_at,
        ai_analysis=serialize_analysis(ticket.ai_analysis),
        pending_approvals_count=pending_count,
    )


def serialize_ticket_detail(ticket: Ticket, include_internal: bool = False) -> TicketDetailResponse:
    base = serialize_ticket(ticket)
    messages = [
        serialize_message(m)
        for m in (ticket.messages or [])
        if include_internal or not m.is_internal
    ]
    approvals = [serialize_approval(a) for a in (ticket.approval_requests or [])]
    return TicketDetailResponse(
        **base.model_dump(),
        messages=messages,
        approval_requests=approvals,
    )
