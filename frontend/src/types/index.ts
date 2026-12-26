export type UserRole = 'customer' | 'admin';

export interface User {
  id: number;
  full_name: string;
  email: string;
  role: UserRole;
  is_active: boolean;
  created_at: string;
}

export interface UserBrief {
  id: number;
  full_name: string;
  email: string;
  role: UserRole;
}

export interface AuthResponse {
  access_token: string;
  token_type: string;
  user: User;
}

export type TicketStatus = 'open' | 'in_progress' | 'pending_approval' | 'resolved' | 'closed';
export type TicketPriority = 'low' | 'medium' | 'high' | 'urgent';

export interface WorkflowStep {
  node: string;
  label: string;
  status: 'completed' | 'skipped' | 'waiting_approval';
  summary: string;
  details: Record<string, unknown>;
}

export interface RAGSource {
  document_id?: number | null;
  title: string;
  filename: string;
  category: string;
  snippet: string;
  score: number;
}

export interface AIAnalysis {
  id: number;
  ticket_id: number;
  predicted_category: string;
  sentiment: string;
  urgency: string;
  recommended_priority: TicketPriority;
  issue_summary: string;
  suggested_resolution: string;
  confidence: number;
  used_fallback: boolean;
  model_name: string;
  needs_more_info: boolean;
  follow_up_question?: string | null;
  recommended_action?: string | null;
  workflow_trace: WorkflowStep[];
  rag_sources: RAGSource[];
  order_context?: Record<string, unknown> | null;
  refund_eligibility?: Record<string, unknown> | null;
  created_at: string;
  updated_at: string;
}

export interface ApprovalRequest {
  id: number;
  ticket_id: number;
  ticket_number?: string | null;
  ticket_subject?: string | null;
  action_type: string;
  status: 'pending' | 'approved' | 'rejected';
  requested_amount?: number | null;
  reason: string;
  ai_recommendation: string;
  order_id?: string | null;
  reviewed_by_id?: number | null;
  reviewed_by_name?: string | null;
  review_notes?: string | null;
  created_at: string;
  reviewed_at?: string | null;
}

export interface TicketMessage {
  id: number;
  ticket_id: number;
  sender_id?: number | null;
  sender_role: 'customer' | 'admin' | 'ai' | 'system';
  sender_name?: string | null;
  body: string;
  is_internal: boolean;
  created_at: string;
}

export interface Ticket {
  id: number;
  ticket_number: string;
  user_id: number;
  customer: UserBrief;
  assigned_to_id?: number | null;
  assignee?: UserBrief | null;
  subject: string;
  description: string;
  category: string;
  status: TicketStatus;
  priority: TicketPriority;
  order_id?: string | null;
  resolution_summary?: string | null;
  created_at: string;
  updated_at: string;
  ai_analysis?: AIAnalysis | null;
  pending_approvals_count: number;
}

export interface TicketDetail extends Ticket {
  messages: TicketMessage[];
  approval_requests: ApprovalRequest[];
}

export interface KnowledgeDocument {
  id: number;
  title: string;
  filename: string;
  category: string;
  content_type: string;
  chunk_count: number;
  is_seeded: boolean;
  uploaded_by_id?: number | null;
  preview: string;
  created_at: string;
  updated_at: string;
}

export interface KnowledgeDocumentDetail extends KnowledgeDocument {
  content: string;
}

export interface ChatResponse {
  answer: string;
  sources: RAGSource[];
  sufficient_context: boolean;
  used_fallback: boolean;
  model_name: string;
}

export interface AIRecommendationItem {
  ticket_id: number;
  ticket_number: string;
  subject: string;
  predicted_category: string;
  sentiment: string;
  urgency: string;
  recommended_priority: TicketPriority;
  issue_summary: string;
  suggested_resolution: string;
  recommended_action?: string | null;
  needs_more_info: boolean;
  used_fallback: boolean;
  status: TicketStatus;
}

export interface DashboardStats {
  total_tickets: number;
  open_tickets: number;
  in_progress_tickets: number;
  pending_approval_tickets: number;
  resolved_tickets: number;
  high_priority_tickets: number;
  pending_approvals: number;
  knowledge_documents: number;
  category_distribution: { category: string; count: number }[];
  priority_distribution: { priority: string; count: number }[];
  recent_tickets: Ticket[];
  ai_recommendations: AIRecommendationItem[];
  pending_approval_items: ApprovalRequest[];
  ai_engine_status: {
    gemini_configured: boolean;
    llm_mode: string;
    embedding_backend: string;
    vector_store: string;
    workflow_engine: string;
  };
}

export interface HealthStatus {
  status: string;
  app: string;
  gemini_configured: boolean;
  embedding_backend: string;
  llm_mode: string;
}

export interface SampleOrder {
  found: boolean;
  order_id: string;
  customer_email?: string;
  item?: string;
  amount?: number;
  currency?: string;
  status?: string;
  purchase_date?: string;
  days_since_purchase?: number;
  already_refunded?: boolean;
  duplicate_charge_detected?: boolean;
  category?: string;
}
