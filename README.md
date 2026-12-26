# ResolveAI — Intelligent Customer Support Automation Platform

ResolveAI is an AI-powered customer support automation platform built with **FastAPI**, **SQLAlchemy**, **SQLite**, **Google Gemini API**, **LangGraph**, **ChromaDB**, **Sentence Transformers**, and **React + Vite + TypeScript + Tailwind CSS**.

Customers can submit tickets and chat with a policy-grounded RAG assistant, while administrators triage tickets, inspect AI analysis and 7-node LangGraph workflow traces, manage knowledge base documents, and explicitly approve or reject sensitive operations (refunds, credits, cancellations, security escalations).

---

## Architecture Overview

```
Resolve AI/
├── backend/
│   ├── app/
│   │   ├── main.py                  # FastAPI entrypoint, CORS, lifespan seeding
│   │   ├── core/
│   │   │   ├── config.py            # Pydantic Settings (.env loading)
│   │   │   └── security.py          # bcrypt password hashing & JWT helpers
│   │   ├── database/
│   │   │   ├── session.py           # SQLAlchemy engine & SQLite session
│   │   │   └── seed.py              # Demo users, policies & seeded tickets
│   │   ├── models/                  # User, Ticket, TicketMessage, KnowledgeDocument, AIAnalysis, ApprovalRequest
│   │   ├── schemas/                 # Pydantic request/response & AI JSON validation schemas
│   │   ├── agents/
│   │   │   ├── tools.py             # Simulated order lookup & refund eligibility checker
│   │   │   ├── nodes.py             # 7 LangGraph node implementations
│   │   │   └── workflow.py          # Compiled LangGraph StateGraph with conditional edges
│   │   ├── services/
│   │   │   ├── ai_service.py        # Gemini API structured JSON + deterministic fallback
│   │   │   ├── rag_service.py       # Text extraction, chunking, embeddings, ChromaDB retrieval
│   │   │   ├── agent_service.py     # Persists LangGraph outputs & approval requests
│   │   │   ├── ticket_service.py    # Serialization helpers
│   │   │   └── seed_data.py         # Built-in company policy documents
│   │   └── api/
│   │       ├── deps.py              # JWT & admin RBAC dependencies
│   │       └── routes/              # auth, tickets, dashboard, knowledge, chat
│   ├── tests/                       # Pytest API & workflow tests
│   ├── requirements.txt
│   └── .env.example
└── frontend/
    ├── src/
    │   ├── components/              # Layout, Badges, CreateTicketModal
    │   ├── hooks/                   # useAuth, useToast
    │   ├── pages/                   # Login, Dashboard, Tickets, TicketDetail, Assistant, KnowledgeBase, Settings
    │   ├── services/                # Typed REST API client
    │   └── types/                   # Shared TypeScript interfaces
    ├── package.json
    └── .env.example
```

---

## Key Features

- **Authentication & RBAC**: Customer registration, login, bcrypt password hashing, JWT authentication, and protected administrator endpoints.
- **Ticket Management**: Customers create tickets (with optional Order ID) and view history. Administrators filter by status, priority, category, or search term; assign tickets; update status/priority; add public replies or internal notes; and re-run AI triage.
- **AI Ticket Intelligence**: Structured Pydantic-validated JSON predicting category, sentiment, urgency, recommended priority, issue summary, suggested resolution, confidence, and follow-up question. Uses **Google Gemini API** when `GEMINI_API_KEY` is configured and gracefully falls back to a deterministic triage engine otherwise.
- **RAG Knowledge Assistant**: Upload `.md`, `.txt`, `.pdf`, `.csv`, or `.json` files (or paste policy notes). Chunks with `RecursiveCharacterTextSplitter`, stores vectors in persistent **ChromaDB**, and retrieves with **Sentence Transformers** (`all-MiniLM-L6-v2` when cached/available; deterministic local hash fallback when offline). Refuses to invent policies when context is insufficient and always returns source attribution.
- **7-Node LangGraph Agent Workflow**:
  1. `receive_ticket` — Parses ticket and runs simulated `lookup_order` tool.
  2. `classify_issue` — Initial issue classification and sentiment/urgency detection.
  3. `retrieve_knowledge` — Semantic search in ChromaDB + `check_refund_eligibility` tool.
  4. `evaluate_info_sufficiency` — Determines if customer info (e.g., Order ID) is missing.
  5. `generate_resolution` — Produces a policy-grounded resolution recommendation.
  6. `request_human_approval` — Conditional gate: **never executes refunds automatically**; creates a pending `ApprovalRequest`.
  7. `finalize_response` — Outputs final analysis and full visual execution trace.
- **Admin Dashboard**: KPI cards (total, open, resolved, high-priority, pending approvals), pending approval action banner, category and priority distributions, recent complaints table, and AI-generated recommendations.

---

## Demo Credentials

The database is automatically seeded on first backend startup:

| Role | Email | Password |
| :--- | :--- | :--- |
| **Administrator** | `admin@resolveai.demo` | `Admin@12345` |
| **Lead Agent (Admin)** | `sam.rivera@resolveai.demo` | `Admin@12345` |
| **Customer** | `customer@resolveai.demo` | `Customer@12345` |

### Sample Order IDs (Simulated Order Lookup & Refund Eligibility)

Include any of these in a support ticket's Order ID field or description:

- `ORD-1001` — ResolveAI Pro Plan Annual (\$299.00, 12 days ago → eligible for full refund, pending admin approval)
- `ORD-1002` — Wireless Ergonomic Keyboard (\$129.99, 45 days ago → outside 30-day window; defect triggers 90-day warranty credit review)
- `ORD-1003` — Smart Noise-Canceling Headset (\$199.50, in transit)
- `ORD-1004` — Team Analytics Add-on (\$49.00, duplicate charge detected → eligible for refund, pending admin approval)
- `ORD-1005` — Custom Enterprise Setup Pack (\$499.00, 8 days ago)
- `ORD-1006` — USB-C Multiport Dock (\$79.00, already refunded)

---

## Setup & Installation

### Prerequisites
- Python 3.11+
- Node.js 20+ and npm

### 1. Backend Setup

```powershell
# From the project root
py -3.11 -m venv backend\.venv
backend\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt

# Optional: configure environment variables (copy .env.example to .env)
Copy-Item backend\.env.example backend\.env
```

To enable live **Google Gemini** responses, add your key to `backend/.env`:
```env
GEMINI_API_KEY=your_gemini_api_key
GEMINI_MODEL=gemini-2.0-flash
```

To download and use the `all-MiniLM-L6-v2` SentenceTransformer model (first run requires internet):
```env
EMBEDDING_LOCAL_ONLY=false
```

Start the FastAPI backend:
```powershell
Set-Location backend
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
```
API docs are available at `http://localhost:8000/docs`.

### 2. Frontend Setup

```powershell
Set-Location frontend
npm install
npm run dev
```
Open `http://localhost:5173` in your browser. Vite automatically proxies `/api` requests to `http://127.0.0.1:8000`.

### 3. Running Automated Tests

```powershell
backend\.venv\Scripts\python.exe -m pytest backend/tests -v
```

---

## Key REST API Endpoints

| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Public | Server & AI runtime status |
| `POST` | `/api/auth/register` | Public | Register a new customer account |
| `POST` | `/api/auth/login` | Public | Login & receive JWT bearer token |
| `GET` | `/api/auth/me` | Auth | Current authenticated user |
| `GET` | `/api/auth/admins` | Admin | List active administrators |
| `GET` | `/api/dashboard/stats` | Admin | KPIs, distributions, recent tickets & AI recs |
| `GET` | `/api/tickets` | Auth | List tickets (own for customer, all for admin) |
| `POST` | `/api/tickets` | Auth | Create ticket & trigger LangGraph AI triage |
| `GET` | `/api/tickets/{id}` | Auth | Ticket details, thread, AI analysis, approvals |
| `PATCH` | `/api/tickets/{id}` | Admin | Update status, priority, assignee, category |
| `POST` | `/api/tickets/{id}/messages` | Auth | Add reply (or internal note for admin) |
| `POST` | `/api/tickets/{id}/reanalyze` | Admin | Re-run LangGraph workflow |
| `POST` | `/api/tickets/{id}/approvals/{aid}/decide` | Admin | Approve or reject sensitive action |
| `GET` | `/api/knowledge` | Auth | List indexed knowledge base documents |
| `POST` | `/api/knowledge/upload` | Admin | Upload & index file into ChromaDB |
| `POST` | `/api/knowledge/text` | Admin | Create & index text policy document |
| `DELETE` | `/api/knowledge/{id}` | Admin | Delete document & remove ChromaDB vectors |
| `POST` | `/api/chat/ask` | Auth | Ask RAG knowledge assistant with citations |

---

## MVP Scope & Known Limitations

- **Order Lookup & Refunds**: The order database and refund eligibility checker are simulated in-memory (`app/agents/tools.py`). Approving a refund records the administrator decision and audit message but does not call an external payment processor.
- **Offline Embeddings**: When `EMBEDDING_LOCAL_ONLY=true` and `all-MiniLM-L6-v2` is not yet cached locally, ChromaDB automatically uses a deterministic 384-dim local feature-hashing embedding function so startup is instant and never blocks offline. Set `EMBEDDING_LOCAL_ONLY=false` with internet access to switch to full neural SentenceTransformer embeddings.
- **Chat Persistence**: RAG assistant chat history is kept in browser state for the current session.
- **JWT Secret**: Always replace `JWT_SECRET_KEY` in `backend/.env` before deploying beyond local development.
