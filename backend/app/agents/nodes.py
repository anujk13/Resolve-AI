"""LangGraph node implementations for ResolveAI ticket triage & approval workflow."""

from typing import Any, Dict, List, Optional, TypedDict

from app.agents.tools import check_refund_eligibility, extract_order_id, lookup_order
from app.schemas.ai import AITicketAnalysisSchema, RAGSourceSchema
from app.services.ai_service import analyze_ticket
from app.services.rag_service import rag_service


SENSITIVE_ACTIONS = {"issue_refund", "issue_credit", "cancel_subscription", "escalate_security"}


class TicketAgentState(TypedDict, total=False):
    # Input
    ticket_id: Optional[int]
    ticket_number: str
    subject: str
    description: str
    hinted_category: str
    explicit_order_id: Optional[str]
    force_fallback: bool

    # Intermediate state
    detected_order_id: Optional[str]
    order_context: Optional[Dict[str, Any]]
    refund_eligibility: Optional[Dict[str, Any]]
    rag_sources: List[Dict[str, Any]]
    sufficient_rag_context: bool
    classification: Dict[str, Any]
    used_fallback: bool
    model_name: str
    needs_more_info: bool
    follow_up_question: Optional[str]
    suggested_resolution: str
    recommended_action: str
    requires_human_approval: bool
    approval_payload: Optional[Dict[str, Any]]

    # Audit trail
    workflow_trace: List[Dict[str, Any]]
    final_response: Dict[str, Any]


def _append_trace(
    state: TicketAgentState,
    node: str,
    label: str,
    summary: str,
    status: str = "completed",
    details: Optional[Dict[str, Any]] = None,
) -> List[Dict[str, Any]]:
    trace = list(state.get("workflow_trace") or [])
    trace.append(
        {
            "node": node,
            "label": label,
            "status": status,
            "summary": summary,
            "details": details or {},
        }
    )
    return trace


def receive_ticket_node(state: TicketAgentState) -> Dict[str, Any]:
    """Node 1: Receive customer ticket and inspect for order references."""
    combined = f"{state.get('subject', '')} {state.get('description', '')}"
    order_id = extract_order_id(combined, state.get("explicit_order_id"))
    order_context = lookup_order(order_id) if order_id else None

    if order_id and order_context and order_context.get("found"):
        summary = (
            f"Received ticket {state.get('ticket_number', '')}. "
            f"Detected and verified Order {order_id} ({order_context.get('item')}, ${order_context.get('amount', 0):.2f})."
        )
    elif order_id:
        summary = f"Received ticket {state.get('ticket_number', '')}. Order ID {order_id} was not found in the order system."
    else:
        summary = f"Received ticket {state.get('ticket_number', '')}. No Order ID detected in submission."

    return {
        "detected_order_id": order_id,
        "order_context": order_context,
        "workflow_trace": _append_trace(
            state,
            "receive_ticket",
            "Receive Customer Ticket",
            summary,
            details={"order_id": order_id, "order_found": bool(order_context and order_context.get("found"))},
        ),
    }


def classify_issue_node(state: TicketAgentState) -> Dict[str, Any]:
    """Node 2: Initial issue classification (category, sentiment, urgency, priority)."""
    subject = state.get("subject", "")
    description = state.get("description", "")
    hinted = state.get("hinted_category", "General")
    order_context = state.get("order_context")

    # Run preliminary classification (Gemini API or deterministic fallback)
    analysis, used_fallback, model_name = analyze_ticket(
        subject=subject,
        description=description,
        hinted_category=hinted,
        rag_sources=[],
        order_context=order_context,
        refund_eligibility=None,
        force_fallback=bool(state.get("force_fallback", False)),
    )

    summary = (
        f"Classified as '{analysis.predicted_category}' | Sentiment: {analysis.sentiment} "
        f"| Urgency: {analysis.urgency} | Priority: {analysis.recommended_priority} "
        f"({'fallback' if used_fallback else model_name})."
    )
    return {
        "classification": analysis.model_dump(),
        "used_fallback": used_fallback,
        "model_name": model_name,
        "workflow_trace": _append_trace(
            state,
            "classify_issue",
            "Classify Issue",
            summary,
            details={
                "predicted_category": analysis.predicted_category,
                "sentiment": analysis.sentiment,
                "urgency": analysis.urgency,
                "recommended_priority": analysis.recommended_priority,
                "confidence": analysis.confidence,
                "model_name": model_name,
            },
        ),
    }


def retrieve_knowledge_node(state: TicketAgentState) -> Dict[str, Any]:
    """Node 3: Retrieve relevant policy knowledge from ChromaDB & check refund eligibility."""
    query = f"{state.get('subject', '')}. {state.get('description', '')}"
    sources: List[RAGSourceSchema] = []
    sufficient = False
    try:
        sources, sufficient = rag_service.retrieve(query=query, top_k=4)
    except Exception as exc:
        sources = []
        sufficient = False

    combined_lower = query.lower()
    classification = state.get("classification") or {}
    is_billing_or_refund = (
        classification.get("predicted_category") == "Billing & Refunds"
        or any(w in combined_lower for w in ("refund", "charge", "charged", "double", "duplicate", "cancel", "money back", "damaged", "credit"))
    )

    refund_eligibility = None
    if is_billing_or_refund:
        refund_eligibility = check_refund_eligibility(state.get("order_context") or {}, query)

    source_titles = list(dict.fromkeys(s.title for s in sources))
    summary = (
        f"Retrieved {len(sources)} relevant policy chunk(s) from ChromaDB: {', '.join(source_titles)}."
        if sources
        else "No high-confidence policy documents matched this ticket in ChromaDB."
    )
    if refund_eligibility:
        summary += f" Refund eligibility check: {'ELIGIBLE' if refund_eligibility.get('eligible') else 'NOT ELIGIBLE / NEEDS INFO'}."

    return {
        "rag_sources": [s.model_dump() for s in sources],
        "sufficient_rag_context": sufficient,
        "refund_eligibility": refund_eligibility,
        "workflow_trace": _append_trace(
            state,
            "retrieve_knowledge",
            "Retrieve Relevant Knowledge",
            summary,
            details={
                "sources_count": len(sources),
                "source_titles": source_titles,
                "sufficient_context": sufficient,
                "refund_checked": refund_eligibility is not None,
            },
        ),
    }


def evaluate_info_sufficiency_node(state: TicketAgentState) -> Dict[str, Any]:
    """Node 4: Decide whether additional information is needed from the customer."""
    combined_lower = f"{state.get('subject', '')} {state.get('description', '')}".lower()
    classification = state.get("classification") or {}
    order_context = state.get("order_context")
    refund_eligibility = state.get("refund_eligibility")
    description = (state.get("description") or "").strip()

    needs_more_info = False
    follow_up_question = None

    wants_refund_or_order_action = any(
        w in combined_lower for w in ("refund", "double charge", "duplicate", "order", "package", "tracking", "ship", "deliver", "damaged", "cancel")
    )
    if refund_eligibility and refund_eligibility.get("recommended_action") == "request_info":
        needs_more_info = True
        follow_up_question = "Could you please share your valid Order ID (e.g., ORD-1001) so we can verify your purchase and route the request to an administrator?"
    elif wants_refund_or_order_action and (not order_context or not order_context.get("found")):
        needs_more_info = True
        follow_up_question = "Please provide your Order ID (format: ORD-XXXX) so we can look up the transaction or shipment details."
    elif classification.get("predicted_category") == "Technical Support" and len(description) < 40:
        needs_more_info = True
        follow_up_question = "Could you include the exact error message, browser/device, and when the issue started?"
    elif classification.get("needs_more_info") and classification.get("follow_up_question"):
        needs_more_info = True
        follow_up_question = classification.get("follow_up_question")

    summary = (
        f"Additional information required from customer: {follow_up_question}"
        if needs_more_info
        else "Sufficient information is available to generate a grounded resolution."
    )
    return {
        "needs_more_info": needs_more_info,
        "follow_up_question": follow_up_question,
        "workflow_trace": _append_trace(
            state,
            "evaluate_info_sufficiency",
            "Check Information Sufficiency",
            summary,
            details={"needs_more_info": needs_more_info},
        ),
    }


def generate_resolution_node(state: TicketAgentState) -> Dict[str, Any]:
    """Node 5: Generate final grounded recommended resolution using RAG + tool context."""
    sources_objs = [RAGSourceSchema.model_validate(s) for s in (state.get("rag_sources") or [])]
    analysis, used_fallback, model_name = analyze_ticket(
        subject=state.get("subject", ""),
        description=state.get("description", ""),
        hinted_category=state.get("hinted_category", "General"),
        rag_sources=sources_objs,
        order_context=state.get("order_context"),
        refund_eligibility=state.get("refund_eligibility"),
        force_fallback=bool(state.get("force_fallback", False)),
    )

    # Preserve info sufficiency decision
    needs_more_info = bool(state.get("needs_more_info") or analysis.needs_more_info)
    follow_up_question = state.get("follow_up_question") or analysis.follow_up_question

    # Determine recommended action safely (never auto-execute refunds)
    refund_eligibility = state.get("refund_eligibility")
    recommended_action = analysis.recommended_action or "resolve_with_guidance"
    if refund_eligibility:
        elig_action = refund_eligibility.get("recommended_action")
        if elig_action in ("issue_refund", "issue_credit", "manual_review", "inform_already_refunded"):
            recommended_action = elig_action
        elif elig_action == "request_info" and not state.get("order_context"):
            recommended_action = "request_info"
    elif analysis.predicted_category == "Security & Account" and analysis.recommended_priority == "urgent":
        recommended_action = "escalate_security"

    combined_lower = f"{state.get('subject', '')} {state.get('description', '')}".lower()
    if "cancel" in combined_lower and "subscription" in combined_lower and recommended_action not in ("issue_refund", "request_info"):
        recommended_action = "cancel_subscription"

    classification_dict = analysis.model_dump()
    classification_dict["needs_more_info"] = needs_more_info
    classification_dict["follow_up_question"] = follow_up_question
    classification_dict["recommended_action"] = recommended_action

    requires_approval = recommended_action in SENSITIVE_ACTIONS or (
        refund_eligibility is not None
        and bool(refund_eligibility.get("requires_human_approval"))
        and bool(state.get("order_context") and state["order_context"].get("found"))
    )

    summary = (
        f"Generated recommended resolution (action: {recommended_action}). "
        f"{'Flagged for human administrator approval.' if requires_approval else 'Ready for agent/customer response.'}"
    )

    return {
        "classification": classification_dict,
        "suggested_resolution": analysis.suggested_resolution,
        "recommended_action": recommended_action,
        "needs_more_info": needs_more_info,
        "follow_up_question": follow_up_question,
        "requires_human_approval": requires_approval,
        "used_fallback": used_fallback,
        "model_name": model_name,
        "workflow_trace": _append_trace(
            state,
            "generate_resolution",
            "Generate Recommended Resolution",
            summary,
            details={
                "recommended_action": recommended_action,
                "requires_human_approval": requires_approval,
                "model_name": model_name,
            },
        ),
    }


def request_human_approval_node(state: TicketAgentState) -> Dict[str, Any]:
    """Node 6: Create a human approval payload for sensitive operations (NEVER auto-execute)."""
    recommended_action = state.get("recommended_action", "manual_review")
    order_context = state.get("order_context") or {}
    refund_eligibility = state.get("refund_eligibility") or {}
    classification = state.get("classification") or {}

    action_type = recommended_action if recommended_action in SENSITIVE_ACTIONS else "issue_refund"
    if recommended_action == "manual_review":
        action_type = "issue_credit"

    requested_amount = None
    if action_type in ("issue_refund", "issue_credit"):
        max_amt = refund_eligibility.get("max_refund_amount")
        if max_amt and float(max_amt) > 0:
            requested_amount = float(max_amt)
        elif order_context.get("amount"):
            requested_amount = float(order_context["amount"])

    reason = (
        refund_eligibility.get("reason")
        or classification.get("issue_summary")
        or f"Sensitive action '{action_type}' requested and requires administrator confirmation."
    )

    approval_payload = {
        "action_type": action_type,
        "requested_amount": requested_amount,
        "order_id": order_context.get("order_id") or state.get("detected_order_id"),
        "reason": reason,
        "ai_recommendation": state.get("suggested_resolution", ""),
    }

    amount_label = f" (${requested_amount:.2f})" if requested_amount is not None else ""
    summary = (
        f"Paused automated execution and created approval request for '{action_type}'{amount_label}. "
        "Administrator sign-off is required before executing any refund, credit, cancellation, or security escalation."
    )
    return {
        "approval_payload": approval_payload,
        "workflow_trace": _append_trace(
            state,
            "request_human_approval",
            "Request Human Approval",
            summary,
            status="waiting_approval",
            details=approval_payload,
        ),
    }


def finalize_response_node(state: TicketAgentState) -> Dict[str, Any]:
    """Node 7: Assemble final structured response payload."""
    classification = state.get("classification") or {}
    requires_approval = bool(state.get("requires_human_approval"))

    trace = _append_trace(
        state,
        "finalize_response",
        "Return Final Response",
        (
            "Workflow complete. Awaiting administrator approval for the sensitive action before notifying customer of execution."
            if requires_approval
            else "Workflow complete. Structured AI analysis and resolution recommendation attached to ticket."
        ),
        status="completed",
    )

    final_response = {
        "analysis": classification,
        "used_fallback": bool(state.get("used_fallback", True)),
        "model_name": state.get("model_name", "deterministic-fallback"),
        "needs_more_info": bool(state.get("needs_more_info", False)),
        "follow_up_question": state.get("follow_up_question"),
        "recommended_action": state.get("recommended_action", "resolve_with_guidance"),
        "rag_sources": state.get("rag_sources") or [],
        "order_context": state.get("order_context"),
        "refund_eligibility": state.get("refund_eligibility"),
        "requires_human_approval": requires_approval,
        "approval_payload": state.get("approval_payload"),
        "workflow_trace": trace,
    }
    return {
        "workflow_trace": trace,
        "final_response": final_response,
    }
