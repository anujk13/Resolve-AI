import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Inbox,
  ShieldAlert,
  AlertTriangle,
  Sparkles,
  ArrowRight,
  RefreshCw,
  CheckCircle2,
  BookOpen,
} from 'lucide-react';
import { api } from '../services/api';
import type { DashboardStats } from '../types';
import {
  PriorityBadge,
  StatusBadge,
  AIBadge,
  formatActionLabel,
  formatRelativeDate,
} from '../components/Badges';

export const DashboardPage: React.FC = () => {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadStats = async () => {
    setLoading(true);
    setError('');
    try {
      const data = await api.dashboard.stats();
      setStats(data);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to reach the backend API. Confirm FastAPI is running on port 8000.',
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStats();
  }, []);

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="flex items-center justify-between">
          <div className="space-y-2">
            <div className="h-6 w-40 rounded bg-slate-200" />
            <div className="h-4 w-72 rounded bg-slate-200/70" />
          </div>
          <div className="h-8 w-24 rounded-lg bg-slate-200" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[...Array(4)].map((_, i) => (
            <div key={i} className="h-24 rounded-xl bg-white border border-slate-200" />
          ))}
        </div>
        <div className="h-44 rounded-xl bg-white border border-slate-200" />
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 h-80 rounded-xl bg-white border border-slate-200" />
          <div className="h-80 rounded-xl bg-white border border-slate-200" />
        </div>
      </div>
    );
  }

  if (error || !stats) {
    return (
      <div className="rounded-xl bg-white border border-rose-200 p-8 text-center shadow-card">
        <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-rose-50 text-rose-600 mb-3">
          <AlertTriangle className="h-5 w-5" />
        </div>
        <h2 className="text-sm font-semibold text-slate-900">Could not load dashboard overview</h2>
        <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">{error}</p>
        <button
          onClick={loadStats}
          className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-700 transition"
        >
          <RefreshCw className="h-3.5 w-3.5" /> Retry Loading
        </button>
      </div>
    );
  }

  const openTotal = stats.open_tickets + stats.in_progress_tickets;
  const aiCoveragePct = stats.total_tickets
    ? Math.round((stats.ai_recommendations.length / Math.min(stats.total_tickets, 6)) * 100)
    : 0;
  const maxCatCount = Math.max(1, ...stats.category_distribution.map((c) => c.count));

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-[-0.02em] text-slate-900">Overview</h1>
          <p className="text-[13px] text-slate-500 mt-0.5">
            Actionable queue, urgent tickets, and human-in-the-loop approvals at a glance.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-lg bg-violet-50 border border-violet-200/80 px-2.5 py-1.5 text-[11px] font-medium text-violet-700">
            <Sparkles className="h-3 w-3" />
            {stats.ai_engine_status.gemini_configured
              ? stats.ai_engine_status.llm_mode
              : 'Fallback Triage Engine'}
          </span>
          <button
            onClick={loadStats}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 shadow-card transition"
          >
            <RefreshCw className="h-3.5 w-3.5 text-slate-500" />
            Refresh
          </button>
        </div>
      </div>

      {/* 4 Actionable KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl bg-white border border-slate-200/90 p-4 shadow-card">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Open Tickets</span>
            <Inbox className="h-4 w-4 text-slate-400" />
          </div>
          <div className="mt-2.5 flex items-baseline gap-2">
            <span className="text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">
              {openTotal}
            </span>
            <span className="text-[11px] text-slate-400 tabular-nums">
              of {stats.total_tickets} total
            </span>
          </div>
        </div>

        <div
          className={`rounded-xl border p-4 shadow-card ${
            stats.pending_approvals > 0
              ? 'bg-amber-50/50 border-amber-200'
              : 'bg-white border-slate-200/90'
          }`}
        >
          <div className="flex items-center justify-between">
            <span
              className={`text-xs font-medium ${
                stats.pending_approvals > 0 ? 'text-amber-800' : 'text-slate-500'
              }`}
            >
              Pending Approvals
            </span>
            <ShieldAlert
              className={`h-4 w-4 ${
                stats.pending_approvals > 0 ? 'text-amber-600' : 'text-slate-400'
              }`}
            />
          </div>
          <div className="mt-2.5 flex items-baseline gap-2">
            <span
              className={`text-2xl font-semibold tracking-tight tabular-nums ${
                stats.pending_approvals > 0 ? 'text-amber-900' : 'text-slate-900'
              }`}
            >
              {stats.pending_approvals}
            </span>
            <span
              className={`text-[11px] ${
                stats.pending_approvals > 0 ? 'text-amber-700' : 'text-slate-400'
              }`}
            >
              {stats.pending_approvals > 0 ? 'needs review' : 'all clear'}
            </span>
          </div>
        </div>

        <div className="rounded-xl bg-white border border-slate-200/90 p-4 shadow-card">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">High Urgency</span>
            <AlertTriangle
              className={`h-4 w-4 ${
                stats.high_priority_tickets > 0 ? 'text-rose-500' : 'text-slate-400'
              }`}
            />
          </div>
          <div className="mt-2.5 flex items-baseline gap-2">
            <span className="text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">
              {stats.high_priority_tickets}
            </span>
            <span className="text-[11px] text-slate-400">high & urgent</span>
          </div>
        </div>

        <div className="rounded-xl bg-white border border-slate-200/90 p-4 shadow-card">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">AI Coverage</span>
            <Sparkles className="h-4 w-4 text-violet-600" />
          </div>
          <div className="mt-2.5 flex items-baseline gap-2">
            <span className="text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">
              {aiCoveragePct}%
            </span>
            <span className="text-[11px] text-slate-400 tabular-nums">
              {stats.resolved_tickets} resolved
            </span>
          </div>
        </div>
      </div>

      {/* Prominent "Needs Your Approval" HITL Queue */}
      <section className="rounded-xl bg-white border border-slate-200/90 shadow-card overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-100 bg-amber-50/40">
          <div className="flex items-center gap-2.5">
            <span
              className={`flex h-6 w-6 items-center justify-center rounded-md ${
                stats.pending_approvals > 0
                  ? 'bg-amber-100 text-amber-700'
                  : 'bg-emerald-100 text-emerald-700'
              }`}
            >
              {stats.pending_approvals > 0 ? (
                <ShieldAlert className="h-3.5 w-3.5" />
              ) : (
                <CheckCircle2 className="h-3.5 w-3.5" />
              )}
            </span>
            <div>
              <h2 className="text-[13px] font-semibold text-slate-900">Needs Your Approval</h2>
              <p className="text-[11px] text-slate-500">
                Sensitive actions are paused by the LangGraph gate until an admin decides.
              </p>
            </div>
          </div>
          <Link
            to="/tickets"
            className="text-xs font-medium text-indigo-600 hover:text-indigo-700 inline-flex items-center gap-1 whitespace-nowrap"
          >
            View queue <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {stats.pending_approval_items.length === 0 ? (
          <div className="px-5 py-8 text-center">
            <CheckCircle2 className="h-6 w-6 text-emerald-500 mx-auto mb-2" />
            <p className="text-sm font-medium text-slate-800">All approvals reviewed</p>
            <p className="text-xs text-slate-500 mt-0.5">
              No pending refunds, credits, cancellations, or security escalations.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {stats.pending_approval_items.map((ap) => (
              <Link
                key={ap.id}
                to={`/tickets/${ap.ticket_id}`}
                className="group flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-3.5 hover:bg-slate-50/90 transition"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-mono font-semibold text-slate-500">
                      {ap.ticket_number}
                    </span>
                    <span className="inline-flex items-center rounded-md bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800 ring-1 ring-inset ring-amber-200/80">
                      {formatActionLabel(ap.action_type)}
                    </span>
                    {ap.requested_amount != null && ap.requested_amount > 0 && (
                      <span className="text-xs font-semibold text-slate-900 tabular-nums">
                        ${ap.requested_amount.toFixed(2)}
                      </span>
                    )}
                    {ap.order_id && (
                      <span className="text-[11px] font-mono text-slate-400">{ap.order_id}</span>
                    )}
                  </div>
                  <p className="text-[13px] font-medium text-slate-900 group-hover:text-indigo-700 truncate mt-1">
                    {ap.ticket_subject}
                  </p>
                  <p className="text-xs text-slate-500 line-clamp-1 mt-0.5">{ap.reason}</p>
                </div>

                <span className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white group-hover:bg-indigo-600 transition shrink-0 self-start sm:self-center">
                  Review Decision
                  <ArrowRight className="h-3.5 w-3.5" />
                </span>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* Secondary Row: Recent Tickets + Category & AI Insights */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-8 rounded-xl bg-white border border-slate-200/90 shadow-card overflow-hidden">
          <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-100">
            <h2 className="text-[13px] font-semibold text-slate-900">Recent Tickets</h2>
            <Link
              to="/tickets"
              className="text-xs font-medium text-indigo-600 hover:text-indigo-700 inline-flex items-center gap-1"
            >
              All tickets <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          {stats.recent_tickets.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">No tickets submitted yet.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-medium text-slate-500">
                  <tr>
                    <th className="px-5 py-2.5">Ticket</th>
                    <th className="px-4 py-2.5">Priority</th>
                    <th className="px-4 py-2.5">Status</th>
                    <th className="px-5 py-2.5 text-right">Updated</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {stats.recent_tickets.map((t) => (
                    <tr key={t.id} className="hover:bg-slate-50/80 transition">
                      <td className="px-5 py-3">
                        <Link to={`/tickets/${t.id}`} className="block group">
                          <div className="flex items-center gap-2">
                            <span className="text-[11px] font-mono text-slate-400">
                              {t.ticket_number}
                            </span>
                            <span className="text-[13px] font-medium text-slate-900 group-hover:text-indigo-700 truncate max-w-[290px]">
                              {t.subject}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 mt-0.5 text-[11px] text-slate-400">
                            <span>{t.customer.full_name}</span>
                            <span>•</span>
                            <span>{t.category}</span>
                          </div>
                        </Link>
                      </td>
                      <td className="px-4 py-3">
                        <PriorityBadge priority={t.priority} />
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={t.status} />
                      </td>
                      <td className="px-5 py-3 text-[11px] text-slate-400 text-right whitespace-nowrap tabular-nums">
                        {formatRelativeDate(t.updated_at)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Right rail: Category Breakdown + AI Highlights */}
        <div className="lg:col-span-4 space-y-5">
          <div className="rounded-xl bg-white border border-slate-200/90 shadow-card p-5">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-[13px] font-semibold text-slate-900">Ticket Distribution</h2>
              <span className="text-[11px] text-slate-400">By category</span>
            </div>
            {stats.category_distribution.length === 0 ? (
              <p className="text-xs text-slate-400">No ticket data yet.</p>
            ) : (
              <div className="space-y-3">
                {stats.category_distribution.map((item) => (
                  <div key={item.category}>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="font-medium text-slate-700 truncate pr-2">
                        {item.category}
                      </span>
                      <span className="font-semibold text-slate-900 tabular-nums">
                        {item.count}
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-indigo-600/85"
                        style={{
                          width: `${Math.max(8, (item.count / maxCatCount) * 100)}%`,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
            <div className="mt-4 pt-3.5 border-t border-slate-100 flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-1.5 text-slate-500">
                <BookOpen className="h-3.5 w-3.5 text-slate-400" />
                Knowledge Base
              </span>
              <Link
                to="/knowledge"
                className="font-medium text-indigo-600 hover:underline tabular-nums"
              >
                {stats.knowledge_documents} policies
              </Link>
            </div>
          </div>

          <div className="rounded-xl bg-white border border-slate-200/90 shadow-card p-5">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-[13px] font-semibold text-slate-900">Latest AI Triage</h2>
              <AIBadge label="LangGraph" />
            </div>
            <div className="space-y-2.5">
              {stats.ai_recommendations.slice(0, 3).map((rec) => (
                <Link
                  key={rec.ticket_id}
                  to={`/tickets/${rec.ticket_id}`}
                  className="block rounded-lg border border-slate-100 bg-slate-50/70 p-3 hover:border-violet-200 hover:bg-violet-50/30 transition"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-mono text-slate-500">{rec.ticket_number}</span>
                    <PriorityBadge priority={rec.recommended_priority} />
                  </div>
                  <p className="text-xs font-medium text-slate-900 truncate mt-1">
                    {rec.subject}
                  </p>
                  <p className="text-[11px] text-slate-500 line-clamp-2 mt-0.5 leading-relaxed">
                    {rec.issue_summary}
                  </p>
                </Link>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
