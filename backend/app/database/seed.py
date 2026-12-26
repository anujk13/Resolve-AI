"""Database seeding helper for ResolveAI demo accounts, policy documents, and sample tickets."""

import logging
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.security import hash_password
from app.models.ticket import Ticket, TicketMessage
from app.models.user import User
from app.services.agent_service import analyze_and_persist_ticket
from app.services.rag_service import rag_service

logger = logging.getLogger(__name__)


def seed_database(db: Session) -> None:
    settings = get_settings()

    # Always ensure knowledge docs are seeded and indexed
    rag_service.ensure_seeded_and_indexed(db)

    if not settings.seed_demo_data:
        return

    # 1. Default Admin account
    admin = db.query(User).filter(User.email == settings.default_admin_email.lower()).first()
    if not admin:
        admin = User(
            full_name="Maya Chen (Admin)",
            email=settings.default_admin_email.lower(),
            password_hash=hash_password(settings.default_admin_password),
            role="admin",
            is_active=True,
        )
        db.add(admin)
        db.flush()

    # 2. Second Admin (for ticket assignment dropdown demonstration)
    admin2 = db.query(User).filter(User.email == "sam.rivera@resolveai.demo").first()
    if not admin2:
        admin2 = User(
            full_name="Sam Rivera (Lead Agent)",
            email="sam.rivera@resolveai.demo",
            password_hash=hash_password(settings.default_admin_password),
            role="admin",
            is_active=True,
        )
        db.add(admin2)
        db.flush()

    # 3. Demo Customer account
    customer = db.query(User).filter(User.email == settings.default_customer_email.lower()).first()
    if not customer:
        customer = User(
            full_name="Jordan Ellis",
            email=settings.default_customer_email.lower(),
            password_hash=hash_password(settings.default_customer_password),
            role="customer",
            is_active=True,
        )
        db.add(customer)
        db.flush()

    # Additional customer for realistic dashboard variety
    customer2 = db.query(User).filter(User.email == "alex.morgan@example.com").first()
    if not customer2:
        customer2 = User(
            full_name="Alex Morgan",
            email="alex.morgan@example.com",
            password_hash=hash_password("Customer@12345"),
            role="customer",
            is_active=True,
        )
        db.add(customer2)
        db.flush()

    db.commit()

    # 4. Realistic sample tickets (only if database currently has none)
    if db.query(Ticket).count() > 0:
        return

    sample_tickets = [
        {
            "ticket_number": "RAI-1001",
            "user": customer,
            "assignee": admin,
            "subject": "Duplicate charge on Team Analytics Add-on",
            "description": "Hi, I was charged twice for my Team Analytics Add-on on order ORD-1004. This is unacceptable and I need a refund for the duplicate payment immediately.",
            "category": "Billing & Refunds",
            "order_id": "ORD-1004",
            "initial_status": "open",
        },
        {
            "ticket_number": "RAI-1002",
            "user": customer,
            "assignee": None,
            "subject": "Requesting refund for annual Pro Plan within 30 days",
            "description": "We decided to consolidate tools and would like to cancel our ResolveAI Pro Plan (annual) purchased 12 days ago under order ORD-1001 and request a full refund.",
            "category": "Billing & Refunds",
            "order_id": "ORD-1001",
            "initial_status": "open",
        },
        {
            "ticket_number": "RAI-1003",
            "user": customer2,
            "assignee": admin2,
            "subject": "Unauthorized login alert from unknown location",
            "description": "I received an email about a suspicious login to my account from a city I have never visited. I think my account may be compromised — please help ASAP!",
            "category": "Security & Account",
            "order_id": None,
            "initial_status": "open",
        },
        {
            "ticket_number": "RAI-1004",
            "user": customer,
            "assignee": admin2,
            "subject": "Where is my headset order ORD-1003?",
            "description": "My Smart Noise-Canceling Headset (ORD-1003) has been stuck in transit for a few days and tracking has barely moved. Can you check when it will arrive?",
            "category": "Shipping & Delivery",
            "order_id": "ORD-1003",
            "initial_status": "in_progress",
        },
        {
            "ticket_number": "RAI-1005",
            "user": customer2,
            "assignee": admin,
            "subject": "Dashboard filters fail to load after browser update",
            "description": "Whenever I click the priority filter on the Tickets page, the table stays blank and shows a brief spinner. I tried refreshing once and the issue persists.",
            "category": "Technical Support",
            "order_id": None,
            "initial_status": "resolved",
            "resolution_summary": "Guided customer to perform a hard refresh and clear stale cached assets; confirmed resolved.",
        },
        {
            "ticket_number": "RAI-1006",
            "user": customer,
            "assignee": None,
            "subject": "Refund request for older ergonomic keyboard purchase",
            "description": "My Wireless Ergonomic Keyboard from order ORD-1002 is outside the 30-day window (45 days ago), and one key has stopped registering properly. Can I get a replacement or credit?",
            "category": "Billing & Refunds",
            "order_id": "ORD-1002",
            "initial_status": "open",
        },
        {
            "ticket_number": "RAI-1007",
            "user": customer2,
            "assignee": None,
            "subject": "Feature request: dark mode for customer portal",
            "description": "We love ResolveAI so far! It would be awesome if you could add an optional dark mode toggle to the customer ticket portal in a future release.",
            "category": "Product Feedback",
            "order_id": None,
            "initial_status": "open",
        },
    ]

    for item in sample_tickets:
        ticket = Ticket(
            ticket_number=item["ticket_number"],
            user_id=item["user"].id,
            assigned_to_id=item["assignee"].id if item["assignee"] else None,
            subject=item["subject"],
            description=item["description"],
            category=item["category"],
            status="open",
            priority="medium",
            order_id=item["order_id"],
            resolution_summary=item.get("resolution_summary"),
        )
        db.add(ticket)
        db.flush()

        db.add(
            TicketMessage(
                ticket_id=ticket.id,
                sender_id=item["user"].id,
                sender_role="customer",
                body=item["description"],
                is_internal=False,
            )
        )
        db.commit()
        db.refresh(ticket)

        # Run full LangGraph triage workflow using local deterministic engine
        # to avoid hitting Gemini Free Tier rate limits during server startup.
        analyze_and_persist_ticket(db, ticket, add_ai_message=True, force_fallback=True)

        # Restore resolved/in_progress status for demo realism after triage
        if item["initial_status"] == "resolved":
            ticket.status = "resolved"
            db.add(
                TicketMessage(
                    ticket_id=ticket.id,
                    sender_id=admin.id,
                    sender_role="admin",
                    body="We cleared a stale asset cache on our side and confirmed hard-refresh resolves the filter rendering issue. Marking this ticket resolved!",
                    is_internal=False,
                )
            )
            db.commit()
        elif item["initial_status"] == "in_progress" and ticket.status == "open":
            ticket.status = "in_progress"
            db.commit()

    logger.info("Seeded %d sample tickets with AI analyses.", len(sample_tickets))
