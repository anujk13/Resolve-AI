from datetime import datetime, timezone
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import or_
from sqlalchemy.orm import Session, joinedload

from app.agents.tools import lookup_order
from app.api.deps import get_current_user, require_admin
from app.database.session import get_db
from app.models.ai import ApprovalRequest
from app.models.ticket import Ticket, TicketMessage
from app.models.user import User
from app.schemas.ticket import (
    ApprovalDecision,
    ApprovalRequestResponse,
    TicketCreate,
    TicketDetailResponse,
    TicketMessageCreate,
    TicketMessageResponse,
    TicketResponse,
    TicketUpdate,
)
from app.services.agent_service import analyze_and_persist_ticket
from app.services.ticket_service import (
    generate_ticket_number,
    serialize_approval,
    serialize_message,
    serialize_ticket,
    serialize_ticket_detail,
)

router = APIRouter(prefix="/tickets", tags=["Tickets"])


def _get_ticket_or_404(db: Session, ticket_id: int) -> Ticket:
    ticket = (
        db.query(Ticket)
        .options(
            joinedload(Ticket.customer),
            joinedload(Ticket.assignee),
            joinedload(Ticket.ai_analysis),
            joinedload(Ticket.messages).joinedload(TicketMessage.sender),
            joinedload(Ticket.approval_requests).joinedload(ApprovalRequest.reviewed_by),
        )
        .filter(Ticket.id == ticket_id)
        .first()
    )
    if not ticket:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Ticket not found.")
    return ticket


def _ensure_ticket_access(ticket: Ticket, user: User) -> None:
    if user.role != "admin" and ticket.user_id != user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have permission to access this ticket.",
        )


@router.get("", response_model=List[TicketResponse])
def list_tickets(
    status_filter: Optional[str] = Query(default=None, alias="status"),
    priority: Optional[str] = Query(default=None),
    category: Optional[str] = Query(default=None),
    search: Optional[str] = Query(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = db.query(Ticket).options(
        joinedload(Ticket.customer),
        joinedload(Ticket.assignee),
        joinedload(Ticket.ai_analysis),
        joinedload(Ticket.approval_requests),
    )

    if current_user.role != "admin":
        query = query.filter(Ticket.user_id == current_user.id)

    if status_filter and status_filter != "all":
        query = query.filter(Ticket.status == status_filter)
    if priority and priority != "all":
        query = query.filter(Ticket.priority == priority)
    if category and category != "all":
        query = query.filter(Ticket.category == category)
    if search and search.strip():
        like_term = f"%{search.strip()}%"
        query = query.filter(
            or_(
                Ticket.ticket_number.ilike(like_term),
                Ticket.subject.ilike(like_term),
                Ticket.description.ilike(like_term),
                Ticket.order_id.ilike(like_term),
            )
        )

    tickets = query.order_by(Ticket.created_at.desc()).all()
    return [serialize_ticket(t) for t in tickets]


@router.post("", response_model=TicketDetailResponse, status_code=status.HTTP_201_CREATED)
def create_ticket(
    payload: TicketCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ticket = Ticket(
        ticket_number=generate_ticket_number(db),
        user_id=current_user.id,
        subject=payload.subject.strip(),
        description=payload.description.strip(),
        category=payload.category.strip() or "General",
        status="open",
        priority="medium",
        order_id=payload.order_id.strip().upper() if payload.order_id else None,
    )
    db.add(ticket)
    db.flush()

    initial_msg = TicketMessage(
        ticket_id=ticket.id,
        sender_id=current_user.id,
        sender_role=current_user.role,
        body=ticket.description,
        is_internal=False,
    )
    db.add(initial_msg)
    db.commit()
    db.refresh(ticket)

    # Execute the 7-node LangGraph AI workflow automatically upon ticket creation
    analyze_and_persist_ticket(db, ticket, add_ai_message=True)

    full_ticket = _get_ticket_or_404(db, ticket.id)
    return serialize_ticket_detail(full_ticket, include_internal=(current_user.role == "admin"))


@router.get("/orders/sample")
def list_sample_order_ids(current_user: User = Depends(get_current_user)):
    """Helper endpoint exposing simulated order IDs for testing the agent lookup tool."""
    order_ids = ["ORD-1001", "ORD-1002", "ORD-1003", "ORD-1004", "ORD-1005", "ORD-1006"]
    return {"orders": [lookup_order(oid) for oid in order_ids]}


@router.get("/approvals/all", response_model=List[ApprovalRequestResponse])
def list_approvals(
    status_filter: Optional[str] = Query(default=None, alias="status"),
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    query = db.query(ApprovalRequest).options(
        joinedload(ApprovalRequest.ticket),
        joinedload(ApprovalRequest.reviewed_by),
    )
    if status_filter and status_filter != "all":
        query = query.filter(ApprovalRequest.status == status_filter)
    items = query.order_by(ApprovalRequest.created_at.desc()).all()
    return [serialize_approval(a) for a in items]


@router.get("/{ticket_id}", response_model=TicketDetailResponse)
def get_ticket(
    ticket_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ticket = _get_ticket_or_404(db, ticket_id)
    _ensure_ticket_access(ticket, current_user)
    return serialize_ticket_detail(ticket, include_internal=(current_user.role == "admin"))


@router.patch("/{ticket_id}", response_model=TicketDetailResponse)
def update_ticket(
    ticket_id: int,
    payload: TicketUpdate,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    ticket = _get_ticket_or_404(db, ticket_id)

    changes = []
    if payload.status is not None and payload.status != ticket.status:
        changes.append(f"status changed from '{ticket.status}' to '{payload.status}'")
        ticket.status = payload.status
    if payload.priority is not None and payload.priority != ticket.priority:
        changes.append(f"priority changed from '{ticket.priority}' to '{payload.priority}'")
        ticket.priority = payload.priority
    if payload.category is not None and payload.category != ticket.category:
        changes.append(f"category changed to '{payload.category}'")
        ticket.category = payload.category
    if payload.resolution_summary is not None:
        ticket.resolution_summary = payload.resolution_summary.strip()
    if payload.assigned_to_id is not None:
        assignee = db.query(User).filter(User.id == payload.assigned_to_id, User.role == "admin").first()
        if not assignee:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Assigned user must be an active administrator.",
            )
        ticket.assigned_to_id = assignee.id
        changes.append(f"assigned to {assignee.full_name}")

    if changes:
        db.add(
            TicketMessage(
                ticket_id=ticket.id,
                sender_id=admin.id,
                sender_role="system",
                body=f"Admin update by {admin.full_name}: {', '.join(changes)}.",
                is_internal=False,
            )
        )

    db.commit()
    return serialize_ticket_detail(_get_ticket_or_404(db, ticket_id), include_internal=True)


@router.post("/{ticket_id}/messages", response_model=TicketMessageResponse, status_code=status.HTTP_201_CREATED)
def add_ticket_message(
    ticket_id: int,
    payload: TicketMessageCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ticket = _get_ticket_or_404(db, ticket_id)
    _ensure_ticket_access(ticket, current_user)

    is_internal = bool(payload.is_internal and current_user.role == "admin")
    msg = TicketMessage(
        ticket_id=ticket.id,
        sender_id=current_user.id,
        sender_role=current_user.role,
        body=payload.body.strip(),
        is_internal=is_internal,
    )
    db.add(msg)
    if current_user.role == "admin" and ticket.status == "open" and not is_internal:
        ticket.status = "in_progress"
    db.commit()
    db.refresh(msg)
    return serialize_message(msg)


@router.post("/{ticket_id}/reanalyze", response_model=TicketDetailResponse)
def reanalyze_ticket(
    ticket_id: int,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    ticket = _get_ticket_or_404(db, ticket_id)
    analyze_and_persist_ticket(db, ticket, add_ai_message=False, replace_pending_approval=True)
    db.add(
        TicketMessage(
            ticket_id=ticket.id,
            sender_id=admin.id,
            sender_role="system",
            body=f"AI triage workflow re-run by {admin.full_name}.",
            is_internal=True,
        )
    )
    db.commit()
    return serialize_ticket_detail(_get_ticket_or_404(db, ticket_id), include_internal=True)


@router.post("/{ticket_id}/approvals/{approval_id}/decide", response_model=TicketDetailResponse)
def decide_approval(
    ticket_id: int,
    approval_id: int,
    payload: ApprovalDecision,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    ticket = _get_ticket_or_404(db, ticket_id)
    approval = (
        db.query(ApprovalRequest)
        .filter(ApprovalRequest.id == approval_id, ApprovalRequest.ticket_id == ticket.id)
        .first()
    )
    if not approval:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Approval request not found.")
    if approval.status != "pending":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Approval request has already been {approval.status}.",
        )

    approval.status = payload.decision
    approval.reviewed_by_id = admin.id
    approval.review_notes = (payload.review_notes or "").strip() or None
    approval.reviewed_at = datetime.now(timezone.utc)

    amount_text = f" (${approval.requested_amount:.2f})" if approval.requested_amount else ""
    note_text = f" Notes: {approval.review_notes}" if approval.review_notes else ""

    if payload.decision == "approved":
        ticket.status = "in_progress"
        if approval.action_type == "issue_refund":
            sys_body = (
                f"Administrator {admin.full_name} APPROVED refund request '{approval.action_type}'{amount_text}"
                f"{f' for Order {approval.order_id}' if approval.order_id else ''}.{note_text}"
            )
        else:
            sys_body = (
                f"Administrator {admin.full_name} APPROVED sensitive action '{approval.action_type}'{amount_text}.{note_text}"
            )
    else:
        ticket.status = "in_progress"
        sys_body = (
            f"Administrator {admin.full_name} REJECTED proposed action '{approval.action_type}'{amount_text}.{note_text}"
        )

    db.add(
        TicketMessage(
            ticket_id=ticket.id,
            sender_id=admin.id,
            sender_role="system",
            body=sys_body,
            is_internal=False,
        )
    )
    db.commit()
    return serialize_ticket_detail(_get_ticket_or_404(db, ticket_id), include_internal=True)
