import type {
  AuthResponse,
  ChatResponse,
  DashboardStats,
  HealthStatus,
  KnowledgeDocument,
  KnowledgeDocumentDetail,
  SampleOrder,
  Ticket,
  TicketDetail,
  TicketMessage,
  User,
  UserBrief,
} from '../types';

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/$/, '');
const TOKEN_KEY = 'resolveai_token';

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token: string | null): void {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    ...(options.headers as Record<string, string> | undefined),
  };

  if (!(options.body instanceof FormData) && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  if (res.status === 204) {
    return undefined as unknown as T;
  }

  let data: unknown = null;
  const contentType = res.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    data = await res.json();
  } else {
    const text = await res.text();
    data = text ? { detail: text } : null;
  }

  if (!res.ok) {
    const detail =
      data && typeof data === 'object' && 'detail' in data
        ? String((data as { detail: unknown }).detail)
        : `Request failed with status ${res.status}`;
    throw new ApiError(detail, res.status);
  }

  return data as T;
}

export const api = {
  health: () => request<HealthStatus>('/health'),

  auth: {
    login: (email: string, password: string) =>
      request<AuthResponse>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      }),
    register: (full_name: string, email: string, password: string) =>
      request<AuthResponse>('/auth/register', {
        method: 'POST',
        body: JSON.stringify({ full_name, email, password, role: 'customer' }),
      }),
    me: () => request<User>('/auth/me'),
    listAdmins: () => request<UserBrief[]>('/auth/admins'),
  },

  dashboard: {
    stats: () => request<DashboardStats>('/dashboard/stats'),
  },

  tickets: {
    list: (params: { status?: string; priority?: string; category?: string; search?: string } = {}) => {
      const qs = new URLSearchParams();
      if (params.status && params.status !== 'all') qs.set('status', params.status);
      if (params.priority && params.priority !== 'all') qs.set('priority', params.priority);
      if (params.category && params.category !== 'all') qs.set('category', params.category);
      if (params.search?.trim()) qs.set('search', params.search.trim());
      const query = qs.toString() ? `?${qs.toString()}` : '';
      return request<Ticket[]>(`/tickets${query}`);
    },
    get: (id: number) => request<TicketDetail>(`/tickets/${id}`),
    create: (payload: { subject: string; description: string; category: string; order_id?: string }) =>
      request<TicketDetail>('/tickets', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    update: (
      id: number,
      payload: {
        status?: string;
        priority?: string;
        assigned_to_id?: number;
        category?: string;
        resolution_summary?: string;
      },
    ) =>
      request<TicketDetail>(`/tickets/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
    addMessage: (id: number, body: string, is_internal = false) =>
      request<TicketMessage>(`/tickets/${id}/messages`, {
        method: 'POST',
        body: JSON.stringify({ body, is_internal }),
      }),
    reanalyze: (id: number) =>
      request<TicketDetail>(`/tickets/${id}/reanalyze`, {
        method: 'POST',
      }),
    decideApproval: (ticketId: number, approvalId: number, decision: 'approved' | 'rejected', review_notes?: string) =>
      request<TicketDetail>(`/tickets/${ticketId}/approvals/${approvalId}/decide`, {
        method: 'POST',
        body: JSON.stringify({ decision, review_notes }),
      }),
    sampleOrders: () => request<{ orders: SampleOrder[] }>('/tickets/orders/sample'),
  },

  knowledge: {
    list: () => request<KnowledgeDocument[]>('/knowledge'),
    get: (id: number) => request<KnowledgeDocumentDetail>(`/knowledge/${id}`),
    createText: (payload: { title: string; category: string; content: string }) =>
      request<KnowledgeDocument>('/knowledge/text', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    upload: (file: File, title: string, category: string) => {
      const form = new FormData();
      form.append('file', file);
      form.append('title', title);
      form.append('category', category);
      return request<KnowledgeDocument>('/knowledge/upload', {
        method: 'POST',
        body: form,
      });
    },
    delete: (id: number) =>
      request<void>(`/knowledge/${id}`, {
        method: 'DELETE',
      }),
  },

  chat: {
    ask: (message: string, history: { role: string; content: string }[] = []) =>
      request<ChatResponse>('/chat/ask', {
        method: 'POST',
        body: JSON.stringify({ message, history }),
      }),
  },
};
