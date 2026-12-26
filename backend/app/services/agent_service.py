"""Service layer connecting the LangGraph agent workflow to SQLAlchemy persistence."""

import json
from typing import Optional

from sqlalchemy.orm import Session

from app.agents.workflow import run_ticket_agent
from app.models.ai import AIAnalysis, ApprovalRequest
from app.models.ticket import Ticket, TicketMessage


def analyze_and_persist_ticket(
    db: Session,
    ticket: Ticket,
    add_ai_message: bool = True,
    replace_pending_approval: bool = False,
    force_fallback: bool = False,
) -> AIAnalysis:
    """Runs the 7-node LangGraph workflow for a ticket and persists analysis + approval requests."""
    result = run_ticket_agent(
        ticket_number=ticket.ticket_number,
        subject=ticket.subject,
        description=ticket.description,
        hinted_category=ticket.category,
        explicit_order_id=ticket.order_id,
        ticket_id=ticket.id,
        force_fallback=force_fallback,
    )

    data = result["analysis"]

    existing = db.query(AIAnalysis).filter(AIAnalysis.ticket_id == ticket.id).first()
    if existing:
        analysis = existing
    else:
        analysis = AIAnalysis(ticket_id=ticket.id)
        db.add(analysis)

    analysis.predicted_category = data["predicted_category"]
    analysis.sentiment = data["sentiment"]
    analysis.urgency = data["urgency"]
    analysis.recommended_priority = data["recommended_priority"]
    analysis.issue_summary = data["issue_summary"]
    analysis.suggested_resolution = data["suggested_resolution"]
    analysis.confidence = float(data.get("confidence", 0.8))
    analysis.used_fallback = bool(result.get("used_fallback", True))
    analysis.model_name = str(result.get("model_name", "deterministic-fallback"))
    analysis.needs_more_info = bool(result.get("needs_more_info", False))
    analysis.follow_up_question = result.get("follow_up_question")
    analysis.recommended_action = result.get("recommended_action")
    analysis.workflow_trace_json = json.dumps(result.get("workflow_trace") or [])
    analysis.rag_sources_json = json.dumps(result.get("rag_sources") or [])
    analysis.order_context_json = json.dumps(result.get("order_context")) if result.get("order_context") else None
    analysis.refund_eligibility_json = (
        json.dumps(result.get("refund_eligibility")) if result.get("refund_eligibility") else None
    )

    # Set ticket priority from AI recommendation on initial triage only if still default/open
    if ticket.status == "open" and analysis.recommended_priority:
        ticket.priority = analysis.recommended_priority

    # Capture order ID discovered in text if ticket didn't explicitly store one
    if not ticket.order_id and result.get("order_context") and result["order_context"].get("order_id"):
        ticket.order_id = result["order_context"]["order_id"]

    # Create human approval request if required (NEVER execute sensitive actions automatically)
    approval_payload = result.get("approval_payload")
    if result.get("requires_human_approval") and approval_payload:
        existing_pending = (
            db.query(ApprovalRequest)
            .filter(
                ApprovalRequest.ticket_id == ticket.id,
                ApprovalRequest.status == "pending",
            )
            .first()
        )
        if existing_pending and replace_pending_approval:
            existing_pending.action_type = approval_payload["action_type"]
            existing_pending.requested_amount = approval_payload.get("requested_amount")
            existing_pending.reason = approval_payload["reason"]
            existing_pending.ai_recommendation = approval_payload["ai_recommendation"]
            existing_pending.order_id = approval_payload.get("order_id")
        elif not existing_pending:
            approval = ApprovalRequest(
                ticket_id=ticket.id,
                action_type=approval_payload["action_type"],
                status="pending",
                requested_amount=approval_payload.get("requested_amount"),
                reason=approval_payload["reason"],
                ai_recommendation=approval_payload["ai_recommendation"],
                order_id=approval_payload.get("order_id"),
            )
            db.add(approval)
        if ticket.status == "open":
            ticket.status = "pending_approval"

    if add_ai_message:
        ai_body = (
            f"ResolveAI Triage Summary: {analysis.issue_summary}\n\n"
            f"Recommended Resolution: {analysis.suggested_resolution}"
        )
        if result.get("requires_human_approval") and approval_payload:
            ai_body += (
                f"\n\n[Human Approval Required] Proposed action '{approval_payload['action_type']}' "
                "has been queued for administrator review. No automated financial or account action has been executed."
            )
        msg = TicketMessage(
            ticket_id=ticket.id,
            sender_id=None,
            sender_role="ai",
            body=ai_body,
            is_internal=False,
        )
        db.add(msg)

    db.commit()
    db.refresh(analysis)
    db.refresh(ticket)
    return analysis
