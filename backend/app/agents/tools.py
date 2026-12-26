"""Simulated internal business tools for the ResolveAI LangGraph agent."""

from datetime import date, datetime, timedelta
import re
from typing import Any, Dict, Optional


# Simulated order database for demonstration (deterministic relative to today)
def _build_mock_orders() -> Dict[str, Dict[str, Any]]:
    today = date.today()
    return {
        "ORD-1001": {
            "order_id": "ORD-1001",
            "customer_email": "customer@resolveai.demo",
            "item": "ResolveAI Pro Plan (Annual)",
            "amount": 299.00,
            "currency": "USD",
            "status": "delivered",
            "purchase_date": (today - timedelta(days=12)).isoformat(),
            "days_since_purchase": 12,
            "payment_method": "Visa •••• 4242",
            "already_refunded": False,
            "category": "subscription",
        },
        "ORD-1002": {
            "order_id": "ORD-1002",
            "customer_email": "customer@resolveai.demo",
            "item": "Wireless Ergonomic Keyboard",
            "amount": 129.99,
            "currency": "USD",
            "status": "delivered",
            "purchase_date": (today - timedelta(days=45)).isoformat(),
            "days_since_purchase": 45,
            "payment_method": "Mastercard •••• 8810",
            "already_refunded": False,
            "category": "hardware",
        },
        "ORD-1003": {
            "order_id": "ORD-1003",
            "customer_email": "customer@resolveai.demo",
            "item": "Smart Noise-Canceling Headset",
            "amount": 199.50,
            "currency": "USD",
            "status": "in_transit",
            "purchase_date": (today - timedelta(days=5)).isoformat(),
            "days_since_purchase": 5,
            "estimated_delivery": (today + timedelta(days=2)).isoformat(),
            "payment_method": "Visa •••• 4242",
            "already_refunded": False,
            "category": "hardware",
        },
        "ORD-1004": {
            "order_id": "ORD-1004",
            "customer_email": "alex.morgan@example.com",
            "item": "Team Analytics Add-on (Monthly)",
            "amount": 49.00,
            "currency": "USD",
            "status": "charged",
            "purchase_date": (today - timedelta(days=2)).isoformat(),
            "days_since_purchase": 2,
            "payment_method": "Amex •••• 1004",
            "already_refunded": False,
            "duplicate_charge_detected": True,
            "category": "billing",
        },
        "ORD-1005": {
            "order_id": "ORD-1005",
            "customer_email": "priya.nair@example.com",
            "item": "Custom Enterprise Setup Pack",
            "amount": 499.00,
            "currency": "USD",
            "status": "delivered",
            "purchase_date": (today - timedelta(days=8)).isoformat(),
            "days_since_purchase": 8,
            "payment_method": "ACH Transfer",
            "already_refunded": False,
            "category": "digital_service",
        },
        "ORD-1006": {
            "order_id": "ORD-1006",
            "customer_email": "david.kim@example.com",
            "item": "USB-C Multiport Dock",
            "amount": 79.00,
            "currency": "USD",
            "status": "delivered",
            "purchase_date": (today - timedelta(days=18)).isoformat(),
            "days_since_purchase": 18,
            "payment_method": "Visa •••• 9912",
            "already_refunded": True,
            "category": "hardware",
        },
    }


ORDER_ID_PATTERN = re.compile(r"\bORD-\d{3,6}\b", re.IGNORECASE)


def extract_order_id(text: str, explicit_order_id: Optional[str] = None) -> Optional[str]:
    if explicit_order_id and explicit_order_id.strip():
        return explicit_order_id.strip().upper()
    match = ORDER_ID_PATTERN.search(text or "")
    return match.group(0).upper() if match else None


def lookup_order(order_id: Optional[str]) -> Dict[str, Any]:
    """Simulated order lookup tool."""
    if not order_id:
        return {"found": False, "error": "No order ID provided."}
    normalized = order_id.strip().upper()
    orders = _build_mock_orders()
    order = orders.get(normalized)
    if not order:
        return {
            "found": False,
            "order_id": normalized,
            "error": f"Order {normalized} was not found in the order system.",
        }
    return {"found": True, **order}


def check_refund_eligibility(order_info: Dict[str, Any], issue_text: str = "") -> Dict[str, Any]:
    """Simulated refund eligibility checker enforcing company policy rules.

    Note: This tool NEVER executes a refund. It only evaluates eligibility and
    prepares a recommendation for human administrator approval.
    """
    if not order_info or not order_info.get("found"):
        return {
            "eligible": False,
            "requires_human_approval": True,
            "reason": "Order could not be verified. Customer must provide a valid order ID (e.g., ORD-1001).",
            "recommended_action": "request_info",
            "max_refund_amount": 0.0,
            "policy_basis": "Order verification required before any refund assessment.",
        }

    order_id = order_info["order_id"]
    amount = float(order_info["amount"])
    days = int(order_info.get("days_since_purchase", 999))
    already_refunded = bool(order_info.get("already_refunded", False))
    duplicate_charge = bool(order_info.get("duplicate_charge_detected", False))
    text_lower = (issue_text or "").lower()
    damaged_or_defective = any(
        w in text_lower for w in ("damaged", "broken", "defective", "dead on arrival", "not working", "faulty")
    )

    if already_refunded:
        return {
            "eligible": False,
            "requires_human_approval": False,
            "order_id": order_id,
            "reason": f"Order {order_id} has already been refunded.",
            "recommended_action": "inform_already_refunded",
            "max_refund_amount": 0.0,
            "policy_basis": "Duplicate refund prevention rule.",
        }

    if duplicate_charge:
        return {
            "eligible": True,
            "requires_human_approval": True,
            "order_id": order_id,
            "reason": f"Duplicate charge detected on order {order_id}. Eligible for immediate full refund of ${amount:.2f} pending administrator approval.",
            "recommended_action": "issue_refund",
            "max_refund_amount": amount,
            "policy_basis": "Billing Errors Policy: Verified duplicate charges qualify for a 100% refund.",
        }

    if days <= 30:
        return {
            "eligible": True,
            "requires_human_approval": True,
            "order_id": order_id,
            "reason": f"Order {order_id} was purchased {days} days ago (within the 30-day return/refund window). Eligible for full refund of ${amount:.2f}, pending admin approval.",
            "recommended_action": "issue_refund",
            "max_refund_amount": amount,
            "policy_basis": "Refund & Returns Policy: Full refunds within 30 days of purchase.",
        }

    if damaged_or_defective and days <= 90:
        return {
            "eligible": True,
            "requires_human_approval": True,
            "order_id": order_id,
            "reason": f"Order {order_id} is outside 30 days ({days} days) but reports defect/damage within the 90-day warranty replacement window. Recommend admin review for replacement or store credit.",
            "recommended_action": "issue_credit",
            "max_refund_amount": amount,
            "policy_basis": "Warranty Policy: Defective items within 90 days qualify for replacement or store credit.",
        }

    return {
        "eligible": False,
        "requires_human_approval": True,
        "order_id": order_id,
        "reason": f"Order {order_id} was purchased {days} days ago, which exceeds the standard 30-day refund window. Only an administrator may grant a goodwill exception or store credit.",
        "recommended_action": "manual_review",
        "max_refund_amount": round(amount * 0.5, 2),
        "policy_basis": "Refund & Returns Policy: Standard refunds expire after 30 days; exceptions require human approval.",
    }
