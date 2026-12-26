def _login(client, email, password):
    resp = client.post("/api/auth/login", json={"email": email, "password": password})
    assert resp.status_code == 200, resp.text
    return resp.json()["access_token"]


def test_health_endpoint(client):
    resp = client.get("/api/health")
    assert resp.status_code == 200
    body = resp.json()
    assert body["status"] == "ok"
    assert body["app"] == "ResolveAI"


def test_register_and_login_flow(client):
    reg = client.post(
        "/api/auth/register",
        json={
            "full_name": "Test User",
            "email": "newuser@example.com",
            "password": "Password123!",
        },
    )
    assert reg.status_code == 201, reg.text
    data = reg.json()
    assert data["user"]["role"] == "customer"
    assert data["access_token"]

    # Duplicate email returns 409
    dup = client.post(
        "/api/auth/register",
        json={
            "full_name": "Test User",
            "email": "newuser@example.com",
            "password": "Password123!",
        },
    )
    assert dup.status_code == 409

    # Wrong password returns 401
    bad = client.post(
        "/api/auth/login",
        json={"email": "newuser@example.com", "password": "WrongPassword"},
    )
    assert bad.status_code == 401


def test_admin_endpoints_protected(client):
    customer_token = _login(client, "customer@resolveai.demo", "Customer@12345")
    resp = client.get("/api/dashboard/stats", headers={"Authorization": f"Bearer {customer_token}"})
    assert resp.status_code == 403

    # Unauthenticated request returns 401
    resp2 = client.get("/api/tickets")
    assert resp2.status_code == 401


def test_ticket_creation_triggers_ai_and_human_approval(client):
    customer_token = _login(client, "customer@resolveai.demo", "Customer@12345")
    admin_token = _login(client, "admin@resolveai.demo", "Admin@12345")

    create_resp = client.post(
        "/api/tickets",
        headers={"Authorization": f"Bearer {customer_token}"},
        json={
            "subject": "Please refund my order ORD-1001",
            "description": "I purchased the annual Pro plan on ORD-1001 12 days ago and would like a full refund please.",
            "category": "Billing & Refunds",
            "order_id": "ORD-1001",
        },
    )
    assert create_resp.status_code == 201, create_resp.text
    ticket = create_resp.json()
    assert ticket["ai_analysis"] is not None
    assert ticket["ai_analysis"]["predicted_category"] == "Billing & Refunds"
    assert len(ticket["ai_analysis"]["workflow_trace"]) == 7

    # Refund must NEVER auto-execute — must create pending approval request
    assert ticket["status"] == "pending_approval"
    assert len(ticket["approval_requests"]) == 1
    approval = ticket["approval_requests"][0]
    assert approval["status"] == "pending"
    assert approval["action_type"] == "issue_refund"

    # Admin approves the refund request
    decide = client.post(
        f"/api/tickets/{ticket['id']}/approvals/{approval['id']}/decide",
        headers={"Authorization": f"Bearer {admin_token}"},
        json={"decision": "approved", "review_notes": "Verified within 30-day window."},
    )
    assert decide.status_code == 200, decide.text
    updated = decide.json()
    assert updated["approval_requests"][0]["status"] == "approved"
    assert updated["status"] == "in_progress"


def test_rag_knowledge_assistant_answers_and_refuses_unknown(client):
    token = _login(client, "customer@resolveai.demo", "Customer@12345")

    # Known policy question
    known = client.post(
        "/api/chat/ask",
        headers={"Authorization": f"Bearer {token}"},
        json={"message": "What is your refund window and how long do card refunds take?"},
    )
    assert known.status_code == 200, known.text
    k_body = known.json()
    assert k_body["sufficient_context"] is True
    assert len(k_body["sources"]) >= 1
    assert any("Refund" in s["title"] for s in k_body["sources"])

    # Out-of-scope question must acknowledge insufficient info and NOT fabricate sources
    unknown = client.post(
        "/api/chat/ask",
        headers={"Authorization": f"Bearer {token}"},
        json={"message": "Explain quantum teleportation protocols for Martian colony visas."},
    )
    assert unknown.status_code == 200, unknown.text
    u_body = unknown.json()
    assert u_body["sufficient_context"] is False
    assert u_body["sources"] == []
    assert "do not have enough information" in u_body["answer"].lower()


def test_dashboard_stats_and_document_lifecycle(client):
    admin_token = _login(client, "admin@resolveai.demo", "Admin@12345")
    stats = client.get("/api/dashboard/stats", headers={"Authorization": f"Bearer {admin_token}"})
    assert stats.status_code == 200, stats.text
    body = stats.json()
    assert body["total_tickets"] >= 7
    assert body["knowledge_documents"] >= 5
    assert len(body["category_distribution"]) >= 1

    # Add and delete custom policy document
    created = client.post(
        "/api/knowledge/text",
        headers={"Authorization": f"Bearer {admin_token}"},
        json={
            "title": "Holiday Support Hours",
            "category": "Policies",
            "content": "During winter holidays ResolveAI offers live chat from 09:00 to 17:00 UTC and urgent incident coverage 24/7.",
        },
    )
    assert created.status_code == 201, created.text
    doc_id = created.json()["id"]

    deleted = client.delete(f"/api/knowledge/{doc_id}", headers={"Authorization": f"Bearer {admin_token}"})
    assert deleted.status_code == 204


def test_knowledge_file_upload_and_customer_isolation(client):
    admin_token = _login(client, "admin@resolveai.demo", "Admin@12345")
    customer_token = _login(client, "customer@resolveai.demo", "Customer@12345")

    # Upload a markdown document
    upload = client.post(
        "/api/knowledge/upload",
        headers={"Authorization": f"Bearer {admin_token}"},
        data={"title": "Warranty Policy", "category": "Policies"},
        files={"file": ("warranty.md", b"# Warranty\nAll hardware accessories carry a 90-day replacement warranty.", "text/markdown")},
    )
    assert upload.status_code == 201, upload.text
    uploaded_id = upload.json()["id"]
    assert upload.json()["chunk_count"] >= 1

    # Customer cannot upload or delete knowledge docs
    forbidden = client.delete(f"/api/knowledge/{uploaded_id}", headers={"Authorization": f"Bearer {customer_token}"})
    assert forbidden.status_code == 403

    # Clean up
    client.delete(f"/api/knowledge/{uploaded_id}", headers={"Authorization": f"Bearer {admin_token}"})

    # Verify customer only sees their own tickets
    c_tickets = client.get("/api/tickets", headers={"Authorization": f"Bearer {customer_token}"}).json()
    assert all(t["customer"]["email"] == "customer@resolveai.demo" for t in c_tickets)
    a_tickets = client.get("/api/tickets", headers={"Authorization": f"Bearer {admin_token}"}).json()
    assert len(a_tickets) > len(c_tickets)

