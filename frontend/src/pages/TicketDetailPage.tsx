import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Sparkles,
  Send,
  ShieldAlert,
  CheckCircle2,
  XCircle,
  BookOpen,
  Package,
  RefreshCw,
  Loader2,
  GitBranch,
  AlertCircle,
  Clock,
  Lock,
  ChevronDown,
  ChevronRight,
  FileText,
} from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import type { TicketDetail, UserBrief } from '../types';
import {
  PriorityBadge,
  SentimentBadge,
  StatusBadge,
  formatActionLabel,
  formatApproveButtonLabel,
  formatDateTime,
} from '../components/Badges';

export const TicketDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const ticketId = Number(id);
  const { isAdmin } = useAuth();
  const { notify } = useToast();

  const [ticket, setTicket] = useState<TicketDetail | null>(null);
  const [admins, setAdmins] = useState<UserBrief[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [replyText, setReplyText] = useState('');
  const [isInternal, setIsInternal] = useState(false);
  const [sending, setSending] = useState(false);
  const [updatingMeta, setUpdatingMeta] = useState(false);
  const [reanalyzing, setReanalyzing] = useState(false);
  const [approvalNotes, setApprovalNotes] = useState<Record<number, string>>({});
  const [decidingId, setDecidingId] = useState<number | null>(null);

  // Clean collapsible states for right sidebar
  const [traceOpen, setTraceOpen] = useState(false);
  const [expandedSource, setExpandedSource] = useState<number | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const t = await api.tickets.get(ticketId);
      setTicket(t);
      if (isAdmin) {
        const adminList = await api.auth.listAdmins();
        setAdmins(adminList);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not load this ticket. Verify the ticket ID and your access permissions.',
      );
    } finally {
      setLoading(false);
    }
  }, [ticketId, isAdmin]);

  useEffect(() => {
    if (!Number.isNaN(ticketId)) loadData();
  }, [ticketId, loadData]);

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!replyText.trim() || !ticket) return;
    setSending(true);
    try {
      await api.tickets.addMessage(ticket.id, replyText.trim(), isInternal);
      setReplyText('');
      notify(isInternal ? 'Internal note saved.' : 'Reply sent to ticket thread.', 'success');
      setIsInternal(false);
      const updated = await api.tickets.get(ticket.id);
      setTicket(updated);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to send reply.', 'error');
    } finally {
      setSending(false);
    }
  };

  const handleUpdate = async (patch: { status?: string; priority?: string; assigned_to_id?: number }) => {
    if (!ticket) return;
    setUpdatingMeta(true);
    try {
      const updated = await api.tickets.update(ticket.id, patch);
      setTicket(updated);
      notify('Ticket properties updated.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not update ticket.', 'error');
    } finally {
      setUpdatingMeta(false);
    }
  };

  const handleReanalyze = async () => {
    if (!ticket) return;
    setReanalyzing(true);
    try {
      const updated = await api.tickets.reanalyze(ticket.id);
      setTicket(updated);
      window.dispatchEvent(new Event('resolveai:approvals-updated'));
      notify('AI triage workflow re-executed.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Re-analysis failed.', 'error');
    } finally {
      setReanalyzing(false);
    }
  };

  const handleApproval = async (approvalId: number, decision: 'approved' | 'rejected') => {
    if (!ticket) return;
    setDecidingId(approvalId);
    try {
      const updated = await api.tickets.decideApproval(
        ticket.id,
        approvalId,
        decision,
        approvalNotes[approvalId] || '',
      );
      setTicket(updated);
      window.dispatchEvent(new Event('resolveai:approvals-updated'));
      notify(
        decision === 'approved' ? 'Action approved and logged.' : 'Action rejected and logged.',
        decision === 'approved' ? 'success' : 'info',
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to record approval decision.', 'error');
    } finally {
      setDecidingId(null);
    }
  };

  if (loading) {
    return (
      <div className="space-y-5 animate-pulse">
        <div className="h-4 w-28 rounded bg-slate-200" />
        <div className="h-8 w-2/3 rounded bg-slate-200" />
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          <div className="xl:col-span-8 space-y-4">
            <div className="h-32 rounded-xl bg-white border border-slate-200" />
            <div className="h-32 rounded-xl bg-white border border-slate-200" />
            <div className="h-28 rounded-xl bg-white border border-slate-200" />
          </div>
          <div className="xl:col-span-4 space-y-4">
            <div className="h-60 rounded-xl bg-white border border-slate-200" />
            <div className="h-40 rounded-xl bg-white border border-slate-200" />
          </div>
        </div>
      </div>
    );
  }

  if (error || !ticket) {
    return (
      <div className="rounded-xl bg-white border border-rose-200 p-8 text-center shadow-card">
        <AlertCircle className="h-7 w-7 text-rose-500 mx-auto mb-2.5" />
        <h2 className="text-sm font-semibold text-slate-900">Unable to open ticket</h2>
        <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">{error}</p>
        <Link
          to="/tickets"
          className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-700"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Tickets
        </Link>
      </div>
    );
  }

  const ai = ticket.ai_analysis;
  const order = ai?.order_context as Record<string, unknown> | undefined;
  const refund = ai?.refund_eligibility as Record<string, unknown> | undefined;
  const pendingApprovals = ticket.approval_requests.filter((a) => a.status === 'pending');
  const resolvedApprovals = ticket.approval_requests.filter((a) => a.status !== 'pending');

  return (
    <div className="space-y-5">
      {/* Compact Header */}
      <div className="space-y-2.5">
        <Link
          to="/tickets"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 transition"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Tickets
        </Link>

        <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-mono font-semibold text-slate-500">
                {ticket.ticket_number}
              </span>
              <StatusBadge status={ticket.status} />
              <PriorityBadge priority={ticket.priority} />
              {ticket.order_id && (
                <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-mono font-medium text-slate-600 ring-1 ring-inset ring-slate-200">
                  <Package className="h-3 w-3 text-slate-400" />
                  {ticket.order_id}
                </span>
              )}
            </div>
            <h1 className="text-xl font-semibold tracking-[-0.02em] text-slate-900 mt-2">
              {ticket.subject}
            </h1>
            <p className="text-xs text-slate-500 mt-1">
              <span className="font-medium text-slate-700">{ticket.customer.full_name}</span>{' '}
              ({ticket.customer.email}) • Opened {formatDateTime(ticket.created_at)}
            </p>
          </div>

          {isAdmin && (
            <button
              onClick={handleReanalyze}
              disabled={reanalyzing}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 hover:border-violet-200 hover:text-violet-700 disabled:opacity-60 shadow-card transition shrink-0"
            >
              {reanalyzing ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-violet-600" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" />
              )}
              Re-run AI Triage
            </button>
          )}
        </div>
      </div>

      {/* 2-Column Linear / Intercom Layout */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN (Primary): Chronological Conversation Thread + Sticky Reply Composer */}
        <div className="xl:col-span-8 flex flex-col gap-4 min-w-0">
          <div className="space-y-3">
            {ticket.messages.map((m) => {
              const isAI = m.sender_role === 'ai';
              const isSys = m.sender_role === 'system';
              const isAdminMsg = m.sender_role === 'admin';

              if (isSys) {
                return (
                  <div key={m.id} className="flex items-center justify-center py-1">
                    <div className="inline-flex items-center gap-1.5 rounded-full border border-slate-200/80 bg-white px-3 py-1 text-[11px] text-slate-500 shadow-card max-w-xl text-center">
                      <Clock className="h-3 w-3 shrink-0 text-slate-400" />
                      <span>{m.body}</span>
                      <span className="text-slate-300">•</span>
                      <span className="whitespace-nowrap tabular-nums">{formatDateTime(m.created_at)}</span>
                    </div>
                  </div>
                );
              }

              if (m.is_internal) {
                return (
                  <div
                    key={m.id}
                    className="rounded-xl border border-dashed border-amber-300 bg-amber-50/70 p-4"
                  >
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <div className="flex items-center gap-2">
                        <span className="inline-flex items-center gap-1 rounded-md bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800 ring-1 ring-inset ring-amber-300/70">
                          <Lock className="h-2.5 w-2.5" />
                          Internal Note
                        </span>
                        <span className="text-xs font-semibold text-slate-900">
                          {m.sender_name || 'Admin'}
                        </span>
                      </div>
                      <span className="text-[11px] text-amber-700/80 tabular-nums">
                        {formatDateTime(m.created_at)}
                      </span>
                    </div>
                    <p className="text-[13px] text-amber-950/90 whitespace-pre-wrap leading-relaxed">
                      {m.body}
                    </p>
                  </div>
                );
              }

              if (isAI) {
                return (
                  <div
                    key={m.id}
                    className="rounded-xl border border-violet-200/80 bg-violet-50/40 p-4 shadow-card"
                  >
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <div className="flex items-center gap-2">
                        <div className="flex h-6 w-6 items-center justify-center rounded-md bg-violet-100 text-violet-700">
                          <Sparkles className="h-3.5 w-3.5" />
                        </div>
                        <span className="text-xs font-semibold text-slate-900">
                          ResolveAI Assistant
                        </span>
                        <span className="rounded-md bg-violet-100/80 px-1.5 py-0.5 text-[10px] font-medium text-violet-700">
                          AI Draft
                        </span>
                      </div>
                      <span className="text-[11px] text-slate-400 tabular-nums">
                        {formatDateTime(m.created_at)}
                      </span>
                    </div>
                    <p className="text-[13px] text-slate-700 whitespace-pre-wrap leading-relaxed pl-8">
                      {m.body}
                    </p>
                  </div>
                );
              }

              if (isAdminMsg) {
                return (
                  <div
                    key={m.id}
                    className="rounded-xl border border-indigo-200/70 border-l-[3px] border-l-indigo-600 bg-white p-4 shadow-card"
                  >
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <div className="flex items-center gap-2">
                        <div className="flex h-6 w-6 items-center justify-center rounded-full bg-indigo-600 text-[10px] font-semibold text-white">
                          {(m.sender_name || 'A').charAt(0).toUpperCase()}
                        </div>
                        <span className="text-xs font-semibold text-slate-900">
                          {m.sender_name || 'Support Admin'}
                        </span>
                        <span className="rounded-md bg-indigo-50 px-1.5 py-0.5 text-[10px] font-medium text-indigo-700">
                          Support Team
                        </span>
                      </div>
                      <span className="text-[11px] text-slate-400 tabular-nums">
                        {formatDateTime(m.created_at)}
                      </span>
                    </div>
                    <p className="text-[13px] text-slate-700 whitespace-pre-wrap leading-relaxed pl-8">
                      {m.body}
                    </p>
                  </div>
                );
              }

              // Customer message
              return (
                <div
                  key={m.id}
                  className="rounded-xl border border-slate-200/90 bg-white p-4 shadow-card"
                >
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <div className="flex items-center gap-2">
                      <div className="flex h-6 w-6 items-center justify-center rounded-full bg-slate-100 text-[10px] font-semibold text-slate-700 border border-slate-200">
                        {(m.sender_name || 'C').charAt(0).toUpperCase()}
                      </div>
                      <span className="text-xs font-semibold text-slate-900">
                        {m.sender_name || 'Customer'}
                      </span>
                      <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                        Customer
                      </span>
                    </div>
                    <span className="text-[11px] text-slate-400 tabular-nums">
                      {formatDateTime(m.created_at)}
                    </span>
                  </div>
                  <p className="text-[13px] text-slate-800 whitespace-pre-wrap leading-relaxed pl-8">
                    {m.body}
                  </p>
                </div>
              );
            })}
          </div>

          {/* Sticky Reply Composer */}
          <form
            onSubmit={handleSendMessage}
            className={`sticky bottom-4 z-10 rounded-xl border p-3.5 shadow-composer transition-colors ${
              isInternal
                ? 'bg-amber-50/95 border-amber-300 backdrop-blur-sm'
                : 'bg-white/95 border-slate-200 backdrop-blur-sm'
            }`}
          >
            {isAdmin && (
              <div className="flex items-center gap-1 mb-2.5 border-b border-slate-200/70 pb-2">
                <button
                  type="button"
                  onClick={() => setIsInternal(false)}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition ${
                    !isInternal
                      ? 'bg-indigo-600 text-white'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  Reply to Customer
                </button>
                <button
                  type="button"
                  onClick={() => setIsInternal(true)}
                  className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-medium transition ${
                    isInternal
                      ? 'bg-amber-600 text-white'
                      : 'text-slate-600 hover:bg-amber-100/70 hover:text-amber-900'
                  }`}
                >
                  <Lock className="h-3 w-3" />
                  Internal Note
                </button>
              </div>
            )}
            <textarea
              rows={3}
              value={replyText}
              onChange={(e) => setReplyText(e.target.value)}
              placeholder={
                isInternal
                  ? 'Leave an internal note only visible to administrators...'
                  : 'Write a clear, helpful reply...'
              }
              className={`w-full rounded-lg border px-3 py-2 text-[13px] focus:outline-none focus:ring-2 resize-none ${
                isInternal
                  ? 'border-amber-200 bg-white focus:border-amber-500 focus:ring-amber-500/15'
                  : 'border-slate-200 bg-slate-50/50 focus:bg-white focus:border-indigo-500 focus:ring-indigo-500/15'
              }`}
            />
            <div className="mt-2.5 flex items-center justify-between gap-2">
              <span className="text-[11px] text-slate-400">
                {isInternal
                  ? 'Hidden from customer view.'
                  : 'Visible to the customer in this ticket thread.'}
              </span>
              <button
                type="submit"
                disabled={sending || !replyText.trim()}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-medium text-white disabled:opacity-50 transition ${
                  isInternal
                    ? 'bg-amber-600 hover:bg-amber-700'
                    : 'bg-indigo-600 hover:bg-indigo-700'
                }`}
              >
                {sending ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Send className="h-3.5 w-3.5" />
                )}
                {isInternal ? 'Add Internal Note' : 'Send Reply'}
              </button>
            </div>
          </form>
        </div>

        {/* RIGHT COLUMN (Sticky Sidebar): HITL Approvals, AI Intelligence, Properties, RAG Chips, Collapsible Trace */}
        <aside className="xl:col-span-4 xl:sticky xl:top-6 space-y-4">
          {/* 1. Prominent Pending HITL Approval Card */}
          {pendingApprovals.map((ap) => (
            <div
              key={ap.id}
              className="rounded-xl border border-amber-300 bg-amber-50/70 p-4 shadow-card space-y-3"
            >
              <div className="flex items-start gap-2.5">
                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-amber-500 text-white mt-0.5">
                  <ShieldAlert className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <h2 className="text-xs font-semibold text-amber-950">
                      Approval Required
                    </h2>
                    {ap.requested_amount != null && ap.requested_amount > 0 && (
                      <span className="rounded bg-white px-1.5 py-0.5 text-[11px] font-semibold text-slate-900 border border-amber-200 tabular-nums">
                        ${ap.requested_amount.toFixed(2)}
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] font-medium text-amber-800 mt-0.5">
                    {formatActionLabel(ap.action_type)}
                    {ap.order_id ? ` • ${ap.order_id}` : ''}
                  </div>
                </div>
              </div>

              <p className="text-xs text-slate-700 leading-relaxed">{ap.reason}</p>

              {isAdmin ? (
                <div className="space-y-2 pt-2 border-t border-amber-200/80">
                  <input
                    type="text"
                    value={approvalNotes[ap.id] || ''}
                    onChange={(e) =>
                      setApprovalNotes((prev) => ({ ...prev, [ap.id]: e.target.value }))
                    }
                    placeholder="Add decision note (optional)..."
                    className="w-full rounded-lg border border-amber-200 bg-white px-2.5 py-1.5 text-xs focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/15"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      onClick={() => handleApproval(ap.id, 'approved')}
                      disabled={decidingId === ap.id}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-60 transition"
                    >
                      {decidingId === ap.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      )}
                      {formatApproveButtonLabel(ap.action_type)}
                    </button>
                    <button
                      onClick={() => handleApproval(ap.id, 'rejected')}
                      disabled={decidingId === ap.id}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-rose-300 bg-white px-3 py-2 text-xs font-medium text-rose-700 hover:bg-rose-50 disabled:opacity-60 transition"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      Reject Request
                    </button>
                  </div>
                </div>
              ) : (
                <p className="text-[11px] font-medium text-amber-800 pt-2 border-t border-amber-200/70">
                  Awaiting administrator sign-off. No financial action runs automatically.
                </p>
              )}
            </div>
          ))}

          {/* 2. AI Intelligence Card (Violet accents strictly for AI) */}
          {ai && (
            <div className="rounded-xl border border-violet-200/90 bg-white shadow-card overflow-hidden">
              <div className="px-4 py-3 border-b border-violet-100 bg-violet-50/60 flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-violet-900">
                  <Sparkles className="h-3.5 w-3.5 text-violet-600" />
                  AI Intelligence
                </span>
                <span className="rounded-md bg-white/90 border border-violet-200/70 px-1.5 py-0.5 text-[10px] font-medium text-violet-700">
                  {ai.used_fallback ? 'Fallback' : ai.model_name}
                </span>
              </div>

              <div className="p-4 space-y-3.5">
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <div className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
                      Category
                    </div>
                    <div className="text-xs font-medium text-slate-900 mt-0.5">
                      {ai.predicted_category}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
                      Urgency
                    </div>
                    <div className="mt-0.5">
                      <PriorityBadge priority={ai.urgency === 'critical' ? 'urgent' : ai.urgency} />
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
                      Sentiment
                    </div>
                    <div className="mt-0.5">
                      <SentimentBadge sentiment={ai.sentiment} />
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
                      Confidence
                    </div>
                    <div className="text-xs font-semibold text-slate-900 mt-0.5 tabular-nums">
                      {Math.round(ai.confidence * 100)}%
                    </div>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100">
                  <div className="text-[10px] font-medium uppercase tracking-wider text-slate-400 mb-1">
                    Summary
                  </div>
                  <p className="text-xs text-slate-700 leading-relaxed">{ai.issue_summary}</p>
                </div>

                <div>
                  <div className="text-[10px] font-medium uppercase tracking-wider text-slate-400 mb-1">
                    Recommended Resolution
                  </div>
                  <p className="text-xs text-slate-700 leading-relaxed rounded-lg bg-slate-50 border border-slate-100 p-2.5">
                    {ai.suggested_resolution}
                  </p>
                </div>

                {ai.needs_more_info && ai.follow_up_question && (
                  <div className="rounded-lg bg-amber-50/80 border border-amber-200 px-3 py-2 text-[11px] text-amber-900">
                    <span className="font-semibold">Info needed:</span> {ai.follow_up_question}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 3. Admin Ticket Properties */}
          {isAdmin && (
            <div className="rounded-xl border border-slate-200/90 bg-white p-4 shadow-card space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-semibold text-slate-900">Properties</h2>
                {updatingMeta && <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-600" />}
              </div>
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-3">
                  <label className="text-xs text-slate-500">Status</label>
                  <select
                    value={ticket.status}
                    disabled={updatingMeta}
                    onChange={(e) => handleUpdate({ status: e.target.value })}
                    className="w-40 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-indigo-500 focus:outline-none"
                  >
                    <option value="open">Open</option>
                    <option value="pending_approval">Pending Approval</option>
                    <option value="in_progress">In Progress</option>
                    <option value="resolved">Resolved</option>
                    <option value="closed">Closed</option>
                  </select>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <label className="text-xs text-slate-500">Priority</label>
                  <select
                    value={ticket.priority}
                    disabled={updatingMeta}
                    onChange={(e) => handleUpdate({ priority: e.target.value })}
                    className="w-40 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-indigo-500 focus:outline-none"
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                    <option value="urgent">Urgent</option>
                  </select>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <label className="text-xs text-slate-500">Assignee</label>
                  <select
                    value={ticket.assigned_to_id || ''}
                    disabled={updatingMeta}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      if (val) handleUpdate({ assigned_to_id: val });
                    }}
                    className="w-40 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-indigo-500 focus:outline-none"
                  >
                    <option value="">Unassigned</option>
                    {admins.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.full_name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          )}

          {/* 4. Past Approval History (if any completed) */}
          {resolvedApprovals.length > 0 && (
            <div className="rounded-xl border border-slate-200/90 bg-white p-4 shadow-card space-y-2.5">
              <h2 className="text-xs font-semibold text-slate-900">Approval History</h2>
              {resolvedApprovals.map((ap) => (
                <div
                  key={ap.id}
                  className="rounded-lg bg-slate-50 border border-slate-100 p-2.5 text-xs space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-slate-800">
                      {formatActionLabel(ap.action_type)}
                    </span>
                    <StatusBadge status={ap.status} />
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {ap.reviewed_by_name}
                    {ap.reviewed_at ? ` • ${formatDateTime(ap.reviewed_at)}` : ''}
                  </div>
                  {ap.review_notes && (
                    <div className="text-[11px] text-slate-600 italic">"{ap.review_notes}"</div>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* 5. Order & Refund Tool Output */}
          {(order || refund) && (
            <div className="rounded-xl border border-slate-200/90 bg-white p-4 shadow-card space-y-2.5">
              <div className="flex items-center gap-1.5">
                <Package className="h-3.5 w-3.5 text-slate-400" />
                <h2 className="text-xs font-semibold text-slate-900">Order & Refund Check</h2>
              </div>
              {order && (
                <div className="rounded-lg bg-slate-50 border border-slate-100 p-2.5 text-[11px] space-y-1">
                  {order.found ? (
                    <>
                      <div className="flex justify-between">
                        <span className="text-slate-500">Order</span>
                        <span className="font-mono font-semibold text-slate-900">
                          {String(order.order_id)}
                        </span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span className="text-slate-500">Item</span>
                        <span className="font-medium text-slate-800 text-right truncate">
                          {String(order.item)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">Amount</span>
                        <span className="font-semibold text-slate-900 tabular-nums">
                          ${Number(order.amount || 0).toFixed(2)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">Age</span>
                        <span className="text-slate-700 tabular-nums">
                          {String(order.days_since_purchase)} days ({String(order.status)})
                        </span>
                      </div>
                    </>
                  ) : (
                    <div className="text-rose-600">{String(order.error || 'Order not found.')}</div>
                  )}
                </div>
              )}
              {refund && (
                <div
                  className={`rounded-lg border px-2.5 py-2 text-[11px] leading-relaxed ${
                    refund.eligible
                      ? 'bg-emerald-50/60 border-emerald-200 text-emerald-900'
                      : 'bg-slate-50 border-slate-200 text-slate-700'
                  }`}
                >
                  <span className="font-semibold">
                    {refund.eligible ? 'Eligible (approval required)' : 'Not auto-eligible'}:
                  </span>{' '}
                  {String(refund.reason || '')}
                </div>
              )}
            </div>
          )}

          {/* 6. Cited RAG Policy Chips */}
          {ai && (
            <div className="rounded-xl border border-slate-200/90 bg-white p-4 shadow-card space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                  <BookOpen className="h-3.5 w-3.5 text-slate-400" />
                  Cited Policies
                </span>
                <span className="text-[11px] text-slate-400 tabular-nums">
                  {ai.rag_sources.length}
                </span>
              </div>
              {ai.rag_sources.length === 0 ? (
                <p className="text-[11px] text-slate-500">
                  No high-confidence policy excerpt matched automatically.
                </p>
              ) : (
                <div className="space-y-2">
                  <div className="flex flex-wrap gap-1.5">
                    {ai.rag_sources.map((src, idx) => {
                      const active = expandedSource === idx;
                      return (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => setExpandedSource(active ? null : idx)}
                          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
                            active
                              ? 'border-violet-300 bg-violet-50 text-violet-800'
                              : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300 hover:bg-white'
                          }`}
                        >
                          <FileText className="h-3 w-3 text-violet-500" />
                          <span className="truncate max-w-[160px]">{src.title}</span>
                          <span className="text-[10px] text-slate-400 tabular-nums">
                            {Math.round(src.score * 100)}%
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  {expandedSource !== null && ai.rag_sources[expandedSource] && (
                    <div className="rounded-lg border border-violet-200/80 bg-violet-50/40 p-3 text-[11px] text-slate-700 leading-relaxed">
                      <div className="font-semibold text-violet-900 mb-1">
                        {ai.rag_sources[expandedSource].title}
                      </div>
                      <p>{ai.rag_sources[expandedSource].snippet}</p>
                      <div className="mt-1.5 text-[10px] text-slate-400 font-mono">
                        {ai.rag_sources[expandedSource].filename}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* 7. Collapsible "Inspect 7-Node LangGraph Trace" Accordion */}
          {ai && ai.workflow_trace.length > 0 && (
            <div className="rounded-xl border border-slate-200/90 bg-white shadow-card overflow-hidden">
              <button
                type="button"
                onClick={() => setTraceOpen((prev) => !prev)}
                className="w-full flex items-center justify-between px-4 py-3 text-left hover:bg-slate-50 transition"
                aria-expanded={traceOpen}
              >
                <span className="inline-flex items-center gap-2 text-xs font-semibold text-slate-900">
                  <GitBranch className="h-3.5 w-3.5 text-violet-600" />
                  Inspect {ai.workflow_trace.length}-Node LangGraph Trace
                </span>
                {traceOpen ? (
                  <ChevronDown className="h-4 w-4 text-slate-400" />
                ) : (
                  <ChevronRight className="h-4 w-4 text-slate-400" />
                )}
              </button>

              {traceOpen && (
                <div className="px-4 pb-4 pt-2 border-t border-slate-100 space-y-3">
                  {ai.workflow_trace.map((step, idx) => {
                    const waiting = step.status === 'waiting_approval';
                    return (
                      <div key={`${step.node}-${idx}`} className="flex gap-2.5">
                        <div className="flex flex-col items-center">
                          <div
                            className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold tabular-nums ${
                              waiting
                                ? 'bg-amber-100 text-amber-800 ring-1 ring-amber-300'
                                : 'bg-violet-100 text-violet-700'
                            }`}
                          >
                            {idx + 1}
                          </div>
                          {idx < ai.workflow_trace.length - 1 && (
                            <div className="w-px flex-1 bg-slate-200 my-1" />
                          )}
                        </div>
                        <div className="pb-2 min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-[11px] font-semibold text-slate-900">
                              {step.label}
                            </span>
                            <span className="text-[10px] font-mono text-slate-400">
                              {step.node}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-600 mt-0.5 leading-relaxed">
                            {step.summary}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
};
