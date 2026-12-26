from typing import Dict, List

from pydantic import BaseModel

from app.schemas.ticket import ApprovalRequestResponse, TicketResponse


class CategoryCount(BaseModel):
    category: str
    count: int


class PriorityCount(BaseModel):
    priority: str
    count: int


class AIRecommendationItem(BaseModel):
    ticket_id: int
    ticket_number: str
    subject: str
    predicted_category: str
    sentiment: str
    urgency: str
    recommended_priority: str
    issue_summary: str
    suggested_resolution: str
    recommended_action: str | None = None
    needs_more_info: bool
    used_fallback: bool
    status: str


class DashboardStatsResponse(BaseModel):
    total_tickets: int
    open_tickets: int
    in_progress_tickets: int
    pending_approval_tickets: int
    resolved_tickets: int
    high_priority_tickets: int
    pending_approvals: int
    knowledge_documents: int
    category_distribution: List[CategoryCount]
    priority_distribution: List[PriorityCount]
    recent_tickets: List[TicketResponse]
    ai_recommendations: List[AIRecommendationItem]
    pending_approval_items: List[ApprovalRequestResponse]
    ai_engine_status: Dict[str, str | bool]
