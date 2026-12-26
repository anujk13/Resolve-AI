from datetime import datetime
from typing import Any, Dict, List, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field

from app.schemas.ai import RAGSourceSchema, WorkflowStepSchema
from app.schemas.auth import AdminUserBrief


TicketStatus = Literal["open", "in_progress", "pending_approval", "resolved", "closed"]
TicketPriority = Literal["low", "medium", "high", "urgent"]


class TicketCreate(BaseModel):
    subject: str = Field(..., min_length=4, max_length=200)
    description: str = Field(..., min_length=10, max_length=5000)
    category: str = Field(default="General", min_length=2, max_length=60)
    order_id: Optional[str] = Field(default=None, max_length=64)


class TicketUpdate(BaseModel):
    status: Optional[TicketStatus] = None
    priority: Optional[TicketPriority] = None
    assigned_to_id: Optional[int] = None
    category: Optional[str] = Field(default=None, min_length=2, max_length=60)
    resolution_summary: Optional[str] = Field(default=None, max_length=3000)


class TicketMessageCreate(BaseModel):
    body: str = Field(..., min_length=1, max_length=4000)
    is_internal: bool = False


class TicketMessageResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    ticket_id: int
    sender_id: Optional[int] = None
    sender_role: str
    sender_name: Optional[str] = None
    body: str
    is_internal: bool
    created_at: datetime


class AIAnalysisResponse(BaseModel):
    id: int
    ticket_id: int
    predicted_category: str
    sentiment: str
    urgency: str
    recommended_priority: str
    issue_summary: str
    suggested_resolution: str
    confidence: float
    used_fallback: bool
    model_name: str
    needs_more_info: bool
    follow_up_question: Optional[str] = None
    recommended_action: Optional[str] = None
    workflow_trace: List[WorkflowStepSchema] = Field(default_factory=list)
    rag_sources: List[RAGSourceSchema] = Field(default_factory=list)
    order_context: Optional[Dict[str, Any]] = None
    refund_eligibility: Optional[Dict[str, Any]] = None
    created_at: datetime
    updated_at: datetime


class ApprovalRequestResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    ticket_id: int
    ticket_number: Optional[str] = None
    ticket_subject: Optional[str] = None
    action_type: str
    status: str
    requested_amount: Optional[float] = None
    reason: str
    ai_recommendation: str
    order_id: Optional[str] = None
    reviewed_by_id: Optional[int] = None
    reviewed_by_name: Optional[str] = None
    review_notes: Optional[str] = None
    created_at: datetime
    reviewed_at: Optional[datetime] = None


class ApprovalDecision(BaseModel):
    decision: Literal["approved", "rejected"]
    review_notes: Optional[str] = Field(default=None, max_length=1500)


class TicketResponse(BaseModel):
    id: int
    ticket_number: str
    user_id: int
    customer: AdminUserBrief
    assigned_to_id: Optional[int] = None
    assignee: Optional[AdminUserBrief] = None
    subject: str
    description: str
    category: str
    status: str
    priority: str
    order_id: Optional[str] = None
    resolution_summary: Optional[str] = None
    created_at: datetime
    updated_at: datetime
    ai_analysis: Optional[AIAnalysisResponse] = None
    pending_approvals_count: int = 0


class TicketDetailResponse(TicketResponse):
    messages: List[TicketMessageResponse] = Field(default_factory=list)
    approval_requests: List[ApprovalRequestResponse] = Field(default_factory=list)
