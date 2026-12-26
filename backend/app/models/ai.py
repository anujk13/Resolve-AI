from datetime import datetime, timezone

from sqlalchemy import Boolean, Column, DateTime, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import relationship

from app.database.session import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class AIAnalysis(Base):
    __tablename__ = "ai_analyses"

    id = Column(Integer, primary_key=True, index=True)
    ticket_id = Column(Integer, ForeignKey("tickets.id", ondelete="CASCADE"), unique=True, nullable=False, index=True)

    predicted_category = Column(String(60), nullable=False)
    sentiment = Column(String(30), nullable=False)  # positive | neutral | frustrated | angry | urgent
    urgency = Column(String(20), nullable=False)  # low | medium | high | critical
    recommended_priority = Column(String(20), nullable=False)  # low | medium | high | urgent
    issue_summary = Column(Text, nullable=False)
    suggested_resolution = Column(Text, nullable=False)
    confidence = Column(Float, nullable=False, default=0.8)
    used_fallback = Column(Boolean, default=True, nullable=False)
    model_name = Column(String(80), nullable=False, default="deterministic-fallback")
    needs_more_info = Column(Boolean, default=False, nullable=False)
    follow_up_question = Column(Text, nullable=True)
    recommended_action = Column(String(80), nullable=True)  # e.g. issue_refund, request_info, resolve_with_guidance

    workflow_trace_json = Column(Text, nullable=False, default="[]")
    rag_sources_json = Column(Text, nullable=False, default="[]")
    order_context_json = Column(Text, nullable=True)
    refund_eligibility_json = Column(Text, nullable=True)

    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    ticket = relationship("Ticket", back_populates="ai_analysis")


class ApprovalRequest(Base):
    __tablename__ = "approval_requests"

    id = Column(Integer, primary_key=True, index=True)
    ticket_id = Column(Integer, ForeignKey("tickets.id", ondelete="CASCADE"), nullable=False, index=True)

    action_type = Column(String(60), nullable=False)  # issue_refund | issue_credit | cancel_subscription | escalate_security
    status = Column(String(20), nullable=False, default="pending", index=True)  # pending | approved | rejected
    requested_amount = Column(Float, nullable=True)
    reason = Column(Text, nullable=False)
    ai_recommendation = Column(Text, nullable=False)
    order_id = Column(String(64), nullable=True)

    reviewed_by_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    review_notes = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    reviewed_at = Column(DateTime(timezone=True), nullable=True)

    ticket = relationship("Ticket", back_populates="approval_requests")
    reviewed_by = relationship("User", back_populates="reviewed_approvals")
