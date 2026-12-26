"""Seed data definitions for realistic policies and sample tickets."""

from typing import Dict, List


SEED_DOCUMENTS: List[Dict[str, str]] = [
    {
        "title": "Refund & Returns Policy",
        "filename": "refund_returns_policy.md",
        "category": "Billing & Refunds",
        "content": """# ResolveAI Refund & Returns Policy

## Standard 30-Day Refund Window
Customers may request a full refund within 30 calendar days of the original purchase date for eligible plans, hardware accessories, and unused add-ons.
All refund requests must be verified against the customer's Order ID (format: ORD-XXXX) and approved by a human support administrator before any funds are released. ResolveAI AI agents never execute refunds automatically.

## Refund Processing Time
Once approved by an administrator:
- Credit and debit card refunds are processed within 5 to 7 business days.
- ACH and bank transfer refunds take 7 to 10 business days.
- Store credit is applied immediately to the customer's account.

## Duplicate Charges & Billing Errors
If our billing system detects a verified duplicate charge or overcharge, the customer is eligible for a 100% refund of the duplicate transaction regardless of the 30-day window. An administrator must still confirm and approve the reversal.

## Outside the 30-Day Window
Purchases older than 30 days are not eligible for standard automatic refund consideration. In exceptional circumstances, an administrator may approve a partial refund, goodwill store credit, or product exchange.

## Non-Refundable Items
Custom enterprise onboarding packages that have already been delivered in full, expedited shipping fees, and gift cards are non-refundable unless damaged or undelivered due to an error by ResolveAI.

## Hardware Return Conditions
Hardware items returned under the 30-day policy must include original accessories. Defective hardware is covered under our 90-day limited warranty for free replacement or store credit.""",
    },
    {
        "title": "Shipping & Delivery Policy",
        "filename": "shipping_delivery_policy.md",
        "category": "Shipping & Delivery",
        "content": """# ResolveAI Shipping & Delivery Policy

## Shipping Options & Timelines
- Standard Shipping: 5 to 7 business days (free on orders over $75).
- Expedited Shipping: 2 to 3 business days ($14.99 flat rate).
- Express Next-Day Shipping: 1 business day ($29.99 flat rate) for orders placed before 2:00 PM EST.

## Order Tracking
Customers receive a tracking link via email within 24 hours of dispatch. If tracking has not updated for more than 4 business days, customers should open a support ticket with their Order ID so our team can initiate a carrier investigation.

## Delayed, Lost, or Missing Packages
If a package is more than 5 business days past its estimated delivery date, ResolveAI will file a carrier trace. If confirmed lost, the customer can choose either a free replacement shipment or a full refund (subject to administrator approval).

## Damaged Items on Arrival
Customers must report damaged shipments within 7 days of delivery with a description and photo of the packaging when possible. Replacement shipments are prioritized within 2 business days.""",
    },
    {
        "title": "Account, Security & Privacy Policy",
        "filename": "account_security_policy.md",
        "category": "Security & Account",
        "content": """# ResolveAI Account, Security & Privacy Policy

## Password & Access Recovery
Customers can reset their password from the sign-in screen. If a user reports suspicious login activity, unauthorized access, or potential account compromise, the ticket must be treated as High or Urgent priority and escalated to the Security team immediately.

## Two-Factor Authentication (2FA)
We strongly recommend enabling 2FA on all administrator and team accounts. Administrators cannot disable a customer's 2FA without identity verification.

## Data Retention & Deletion Requests
Under GDPR and CCPA compliance, customers may request a full export or permanent deletion of their personal data. Deletion requests are verified and completed within 14 business days by an authorized administrator.

## API Keys & Credentials
Customers must never share passwords or API keys inside support tickets. If a credential is accidentally pasted, support staff must advise the customer to rotate the key immediately.""",
    },
    {
        "title": "Subscriptions, Billing & Cancellation Policy",
        "filename": "subscriptions_billing_policy.md",
        "category": "Billing & Refunds",
        "content": """# ResolveAI Subscriptions, Billing & Cancellation Policy

## Plan Tiers
- Starter: $0/month (up to 3 agents, 100 tickets/month).
- Pro: $29/month or $299/year (unlimited tickets, AI triage, RAG assistant).
- Enterprise: Custom pricing (SSO, dedicated SLA, custom retention policies).

## Upgrades & Downgrades
Plan upgrades take effect immediately with prorated billing. Downgrades take effect at the end of the current billing cycle.

## Cancellation Policy
Customers may cancel their subscription at any time. Cancellation requests processed by support require administrator confirmation when accompanied by a refund request. After cancellation, access remains active until the end of the paid period.

## Failed Payments
If a recurring payment fails, we retry automatically up to 3 times over 7 days before pausing premium features. No data is deleted during a billing grace period.""",
    },
    {
        "title": "Technical Support & SLA Guidelines",
        "filename": "technical_support_sla.md",
        "category": "Technical Support",
        "content": """# ResolveAI Technical Support & SLA Guidelines

## Response Time Targets (SLA)
- Urgent / Critical (service outage, security incident): First response within 1 hour.
- High (broken core feature, duplicate billing, lost package): First response within 4 hours.
- Medium (general bugs, shipping delay under 5 days, subscription questions): First response within 12 business hours.
- Low (feature requests, general documentation inquiries): First response within 24 business hours.

## Common Troubleshooting Steps
1. Hard-refresh the browser (Ctrl+Shift+R) and clear site cache if UI controls fail to load.
2. Confirm API integrations are using active HTTPS endpoints and valid bearer tokens.
3. For SSO login errors, verify the Identity Provider ACS URL matches your workspace domain.
4. If an issue persists across browsers, share the approximate timestamp and any visible error message so engineering can inspect server logs.

## Scheduled Maintenance
Planned maintenance windows occur on Sundays between 02:00 and 04:00 UTC with at least 48 hours' advance notice.""",
    },
]
