from typing import Any, Dict, List, Literal, Optional

from pydantic import BaseModel, Field


SentimentType = Literal["positive", "neutral", "frustrated", "angry", "urgent"]
UrgencyType = Literal["low", "medium", "high", "critical"]
PriorityType = Literal["low", "medium", "high", "urgent"]


class AITicketAnalysisSchema(BaseModel):
    predicted_category: str = Field(..., min_length=2, max_length=60)
    sentiment: SentimentType
    urgency: UrgencyType
    recommended_priority: PriorityType
    issue_summary: str = Field(..., min_length=5, max_length=600)
    suggested_resolution: str = Field(..., min_length=10, max_length=3000)
    confidence: float = Field(default=0.8, ge=0.0, le=1.0)
    needs_more_info: bool = False
    follow_up_question: Optional[str] = None
    recommended_action: Optional[str] = None


class WorkflowStepSchema(BaseModel):
    node: str
    label: str
    status: Literal["completed", "skipped", "waiting_approval"] = "completed"
    summary: str
    details: Dict[str, Any] = Field(default_factory=dict)


class RAGSourceSchema(BaseModel):
    document_id: Optional[int] = None
    title: str
    filename: str
    category: str
    snippet: str
    score: float
