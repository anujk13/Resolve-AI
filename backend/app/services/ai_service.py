"""AI Ticket Analysis & Answer Generation service with Gemini API + deterministic fallback."""

import json
import logging
import re
from typing import Any, Dict, List, Optional, Tuple

from pydantic import ValidationError

from app.core.config import get_settings
from app.schemas.ai import AITicketAnalysisSchema, RAGSourceSchema

logger = logging.getLogger(__name__)

CATEGORIES = [
    "Billing & Refunds",
    "Shipping & Delivery",
    "Technical Support",
    "Security & Account",
    "Product Feedback",
    "General",
]


def _extract_json_block(raw_text: str) -> Optional[Dict[str, Any]]:
    text = (raw_text or "").strip()
    if not text:
        return None
    # Strip markdown code fences if present
    text = re.sub(r"^```(?:json)?\s*", "", text, flags=re.IGNORECASE)
    text = re.sub(r"\s*```$", "", text)
    try:
        return json.loads(text)
    except json.JSONDecodeError:
        match = re.search(r"\{.*\}", text, flags=re.DOTALL)
        if match:
            try:
                return json.loads(match.group(0))
            except json.JSONDecodeError:
                return None
    return None


def _call_gemini(prompt: str) -> Tuple[Optional[str], Optional[str]]:
    settings = get_settings()
    if not settings.has_gemini_key:
        return None, None
    try:
        import google.generativeai as genai

        genai.configure(api_key=settings.gemini_api_key.strip())
        model = genai.GenerativeModel(settings.gemini_model)
        response = model.generate_content(prompt)
        text = getattr(response, "text", None)
        if text and text.strip():
            return text.strip(), settings.gemini_model
    except Exception as exc:
        logger.warning("Gemini API call failed; falling back to deterministic engine: %s", exc)
    return None, None


def _deterministic_classify(
    subject: str,
    description: str,
    hinted_category: str = "General",
    rag_sources: Optional[List[RAGSourceSchema]] = None,
    order_context: Optional[Dict[str, Any]] = None,
    refund_eligibility: Optional[Dict[str, Any]] = None,
) -> AITicketAnalysisSchema:
    combined = f"{subject} {description}".lower()

    # 1. Category detection
    if any(k in combined for k in ("hack", "unauthorized", "compromis", "suspicious", "breach", "2fa", "password", "login", "locked out", "delete my data", "gdpr", "privacy")):
        category = "Security & Account"
    elif any(k in combined for k in ("refund", "charge", "charged", "billing", "invoice", "double charge", "duplicate", "payment", "subscription", "cancel", "renewal", "overcharg", "credit")):
        category = "Billing & Refunds"
    elif any(k in combined for k in ("ship", "deliver", "package", "tracking", "late", "lost", "delay", "damaged", "box", "carrier", "transit", "missing item")):
        category = "Shipping & Delivery"
    elif any(k in combined for k in ("crash", "error", "bug", "500", "404", "api", "sso", "timeout", "not working", "broken", "fail", "slow", "ui", "dashboard", "freeze", "sync")):
        category = "Technical Support"
    elif any(k in combined for k in ("feature", "suggestion", "roadmap", "dark mode", "would love", "request", "improve")):
        category = "Product Feedback"
    elif hinted_category and hinted_category != "General":
        category = hinted_category
    else:
        category = "General"

    # 2. Sentiment detection
    angry_words = ("furious", "unacceptable", "scam", "lawyer", "terrible", "worst", "disgusting", "ridiculous", "outraged", "stealing", "fraud")
    frustrated_words = ("frustrated", "annoyed", "disappointed", "still waiting", "twice", "broken", "failed", "problem", "issue", "again", "upset", "delay", "missing", "wrong", "damaged")
    urgent_words = ("urgent", "asap", "immediately", "emergency", "critical", "outage", "down", "compromised", "unauthorized", "locked out", "right now")
    positive_words = ("thank", "thanks", "great", "love", "awesome", "appreciate", "helpful", "happy")

    if any(w in combined for w in angry_words):
        sentiment = "angry"
    elif any(w in combined for w in urgent_words):
        sentiment = "urgent"
    elif any(w in combined for w in frustrated_words):
        sentiment = "frustrated"
    elif any(w in combined for w in positive_words):
        sentiment = "positive"
    else:
        sentiment = "neutral"

    # 3. Urgency & priority
    if (
        category == "Security & Account"
        and any(w in combined for w in ("hack", "unauthorized", "compromis", "suspicious", "breach"))
    ) or any(w in combined for w in ("outage", "system down", "cannot access", "emergency", "critical")):
        urgency = "critical"
        priority = "urgent"
    elif (
        sentiment in ("angry", "urgent")
        or any(w in combined for w in ("duplicate", "double charge", "charged twice", "overcharg", "lost package", "damaged"))
        or (order_context and order_context.get("duplicate_charge_detected"))
    ):
        urgency = "high"
        priority = "high"
    elif category in ("Billing & Refunds", "Shipping & Delivery", "Technical Support"):
        urgency = "medium"
        priority = "medium"
    else:
        urgency = "low"
        priority = "low"

    # 4. Short issue summary
    clean_desc = re.sub(r"\s+", " ", description.strip())
    first_sentence = re.split(r"(?<=[.!?])\s+", clean_desc)[0]
    if len(first_sentence) > 190:
        first_sentence = first_sentence[:187].rstrip() + "..."
    issue_summary = f"[{category}] {subject.strip()}. Customer reports: {first_sentence}"
    if len(issue_summary) > 580:
        issue_summary = issue_summary[:577] + "..."

    # 5. Missing info & recommended action
    needs_more_info = False
    follow_up_question = None
    recommended_action = "resolve_with_guidance"

    is_refund_request = any(w in combined for w in ("refund", "double charge", "duplicate", "charge back", "money back", "overcharg", "cancel"))
    is_order_issue = any(w in combined for w in ("order", "package", "ship", "deliver", "tracking", "damaged"))

    if is_refund_request:
        if not order_context or not order_context.get("found"):
            needs_more_info = True
            follow_up_question = "Could you please provide your Order ID (for example, ORD-1001) so our team can verify eligibility and prepare a refund request for administrator approval?"
            recommended_action = "request_info"
        elif refund_eligibility and refund_eligibility.get("eligible"):
            recommended_action = refund_eligibility.get("recommended_action", "issue_refund")
        elif refund_eligibility and refund_eligibility.get("recommended_action") == "inform_already_refunded":
            recommended_action = "inform_already_refunded"
        else:
            recommended_action = "manual_review"
    elif is_order_issue and (not order_context or not order_context.get("found")):
        needs_more_info = True
        follow_up_question = "Please share your Order ID (format: ORD-XXXX) so we can check shipment status and take next steps."
        recommended_action = "request_info"
    elif category == "Security & Account" and priority == "urgent":
        recommended_action = "escalate_security"
    elif category == "Technical Support" and len(clean_desc) < 40:
        needs_more_info = True
        follow_up_question = "Could you share the exact error message, browser/OS, and approximate time the issue occurred?"
        recommended_action = "request_info"

    # 6. Grounded suggested resolution
    lines = []
    if category == "Security & Account" and priority == "urgent":
        lines.append("Treat this ticket as an urgent security escalation. Immediately advise the customer to reset their password, revoke active sessions, and verify 2FA status.")
        lines.append("Do not request or store raw passwords or API keys in the ticket thread. Route to an administrator/security reviewer for account audit.")
    elif is_refund_request:
        if order_context and order_context.get("found") and refund_eligibility:
            lines.append(
                f"Order verified: {order_context['order_id']} ({order_context['item']}, "
                f"${float(order_context['amount']):.2f}, purchased {order_context['days_since_purchase']} days ago)."
            )
            lines.append(refund_eligibility["reason"])
            if refund_eligibility.get("requires_human_approval"):
                lines.append("IMPORTANT: Per company policy, refunds and store credits are never issued automatically. An approval request has been queued for administrator review.")
        else:
            lines.append("Politely acknowledge the billing/refund concern and request the customer's Order ID so we can verify the charge against our 30-day Refund & Returns Policy.")
    elif category == "Shipping & Delivery":
        if order_context and order_context.get("found"):
            lines.append(
                f"Order {order_context['order_id']} ({order_context['item']}) currently shows status '{order_context['status']}'"
                + (f" with estimated delivery {order_context['estimated_delivery']}." if order_context.get("estimated_delivery") else ".")
            )
        lines.append("Check carrier tracking against our Shipping & Delivery Policy (5 business days past estimate qualifies for a carrier trace, replacement, or refund review).")
    elif category == "Technical Support":
        lines.append("Acknowledge the technical issue and guide the customer through initial diagnostics: hard-refresh/clear cache, confirm HTTPS/API credentials, and test in an alternate browser.")
        if needs_more_info and follow_up_question:
            lines.append(f"Request additional details: {follow_up_question}")
    else:
        lines.append("Thank the customer for reaching out, confirm we have logged their request, and provide a clear next step based on our policy documentation.")

    if rag_sources:
        cited = ", ".join(dict.fromkeys(s.title for s in rag_sources[:3]))
        lines.append(f"Relevant policy references: {cited}.")
    else:
        lines.append("Note: No high-confidence policy document matched this ticket automatically. Verify with a human administrator before making policy commitments.")

    if follow_up_question and not any(follow_up_question in l for l in lines):
        lines.append(f"Follow-up question for customer: {follow_up_question}")

    suggested_resolution = " ".join(lines)
    confidence = 0.86 if rag_sources else 0.72
    if category == "General":
        confidence = 0.62

    return AITicketAnalysisSchema(
        predicted_category=category,
        sentiment=sentiment,
        urgency=urgency,
        recommended_priority=priority,
        issue_summary=issue_summary,
        suggested_resolution=suggested_resolution,
        confidence=round(confidence, 2),
        needs_more_info=needs_more_info,
        follow_up_question=follow_up_question,
        recommended_action=recommended_action,
    )


def analyze_ticket(
    subject: str,
    description: str,
    hinted_category: str = "General",
    rag_sources: Optional[List[RAGSourceSchema]] = None,
    order_context: Optional[Dict[str, Any]] = None,
    refund_eligibility: Optional[Dict[str, Any]] = None,
    force_fallback: bool = False,
) -> Tuple[AITicketAnalysisSchema, bool, str]:
    """Analyze a ticket via Gemini API (structured JSON + Pydantic) with deterministic fallback.

    When force_fallback=True (e.g., initial demo seeding), skips live Gemini API calls
    so startup is instant and avoids Free Tier rate limits.

    Returns (analysis_schema, used_fallback, model_name).
    """
    if force_fallback:
        fallback = _deterministic_classify(
            subject=subject,
            description=description,
            hinted_category=hinted_category,
            rag_sources=rag_sources,
            order_context=order_context,
            refund_eligibility=refund_eligibility,
        )
        return fallback, True, "deterministic-fallback"

    sources_text = "\n".join(
        f"- [{s.title}] ({s.category}): {s.snippet}" for s in (rag_sources or [])
    ) or "No matching policy documents found."

    order_text = json.dumps(order_context, indent=2) if order_context else "No order lookup data."
    refund_text = json.dumps(refund_eligibility, indent=2) if refund_eligibility else "Not evaluated."

    prompt = f"""You are ResolveAI, an enterprise customer support triage assistant.
Analyze the following support ticket and respond ONLY with a valid JSON object matching this exact schema:
{{
  "predicted_category": one of {CATEGORIES},
  "sentiment": one of ["positive", "neutral", "frustrated", "angry", "urgent"],
  "urgency": one of ["low", "medium", "high", "critical"],
  "recommended_priority": one of ["low", "medium", "high", "urgent"],
  "issue_summary": "concise 1-2 sentence summary",
  "suggested_resolution": "grounded, empathetic recommended resolution citing ONLY provided policies. NEVER state that a refund has been executed automatically; always say admin approval is required.",
  "confidence": number between 0.0 and 1.0,
  "needs_more_info": boolean,
  "follow_up_question": string or null,
  "recommended_action": one of ["issue_refund", "issue_credit", "cancel_subscription", "escalate_security", "request_info", "manual_review", "inform_already_refunded", "resolve_with_guidance"]
}}

TICKET SUBJECT: {subject}
TICKET DESCRIPTION: {description}
CUSTOMER-SELECTED CATEGORY: {hinted_category}

RETRIEVED POLICY CONTEXT:
{sources_text}

ORDER LOOKUP RESULT:
{order_text}

REFUND ELIGIBILITY RESULT:
{refund_text}

Rules:
- Never fabricate policies not present in the retrieved context.
- Never claim a refund has been automatically processed.
- Output ONLY raw JSON.
"""
    raw, model_name = _call_gemini(prompt)
    if raw and model_name:
        parsed = _extract_json_block(raw)
        if parsed:
            try:
                validated = AITicketAnalysisSchema.model_validate(parsed)
                return validated, False, model_name
            except ValidationError as exc:
                logger.warning("Gemini JSON failed Pydantic validation: %s", exc)

    fallback = _deterministic_classify(
        subject=subject,
        description=description,
        hinted_category=hinted_category,
        rag_sources=rag_sources,
        order_context=order_context,
        refund_eligibility=refund_eligibility,
    )
    return fallback, True, "deterministic-fallback"


def generate_rag_answer(
    question: str,
    sources: List[RAGSourceSchema],
    sufficient_context: bool,
) -> Tuple[str, bool, str]:
    """Generate a grounded RAG response or explicitly acknowledge insufficient knowledge."""
    if not sufficient_context or not sources:
        return (
            "I do not have enough information in the ResolveAI knowledge base to answer that question reliably. "
            "I won't guess or invent company policy. Please submit a support ticket so a human specialist can assist you, "
            "or ask an administrator to upload the relevant policy document to the Knowledge Base.",
            True,
            "deterministic-rag-guardrail",
        )

    context_block = "\n\n".join(
        f"Source {i + 1}: {s.title} ({s.filename})\n{s.snippet}"
        for i, s in enumerate(sources)
    )

    prompt = f"""You are the ResolveAI Knowledge Assistant. Answer the customer's question using ONLY the policy excerpts below.
If the excerpts do not directly answer the question, explicitly say you do not have enough information in the knowledge base and do NOT invent any policy.
Reference the source titles naturally (e.g., "According to the Refund & Returns Policy...").
Keep the answer clear, concise, and helpful.

POLICY EXCERPTS:
{context_block}

CUSTOMER QUESTION:
{question}
"""
    raw, model_name = _call_gemini(prompt)
    if raw and model_name:
        return raw, False, model_name

    # Deterministic grounded synthesis directly from retrieved chunks
    top = sources[0]
    response_parts = [
        f"Based on **{top.title}** (and {len(sources) - 1} related policy excerpt{'s' if len(sources) - 1 != 1 else ''}):"
        if len(sources) > 1
        else f"Based on **{top.title}**:"
    ]
    for src in sources[:3]:
        excerpt = re.sub(r"^#+\s*", "", src.snippet.strip(), flags=re.MULTILINE)
        excerpt = re.sub(r"\s+", " ", excerpt).strip()
        if len(excerpt) > 420:
            excerpt = excerpt[:417].rstrip() + "..."
        response_parts.append(f"- **{src.title}**: {excerpt}")
    response_parts.append(
        "\nIf you need an exception or account-specific action (such as a refund), please open a support ticket so an administrator can review and approve it."
    )
    return "\n".join(response_parts), True, "deterministic-rag-synthesizer"
