import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Plus,
  Search,
  Sparkles,
  ShieldAlert,
  Inbox,
  RefreshCw,
  AlertCircle,
} from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../hooks/useAuth';
import type { Ticket } from '../types';
import {
  PriorityBadge,
  SentimentBadge,
  StatusBadge,
  formatRelativeDate,
} from '../components/Badges';
import { CreateTicketModal } from '../components/CreateTicketModal';

const CATEGORIES = [
  'all',
  'Billing & Refunds',
  'Shipping & Delivery',
  'Technical Support',
  'Security & Account',
  'Product Feedback',
  'General',
];

export const TicketsPage: React.FC = () => {
  const { isAdmin } = useAuth();
  const navigate = useNavigate();

  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [createOpen, setCreateOpen] = useState(false);

  const loadTickets = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await api.tickets.list({
        status: statusFilter,
        priority: priorityFilter,
        category: categoryFilter,
        search,
      });
      setTickets(data);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not load tickets. Check that the backend server is running.',
      );
    } finally {
      setLoading(false);
    }
  }, [statusFilter, priorityFilter, categoryFilter, search]);

  useEffect(() => {
    const timer = setTimeout(loadTickets, 150);
    return () => clearTimeout(timer);
  }, [loadTickets]);

  const hasFilters =
    Boolean(search.trim()) ||
    statusFilter !== 'all' ||
    priorityFilter !== 'all' ||
    categoryFilter !== 'all';

  const clearFilters = () => {
    setSearch('');
    setStatusFilter('all');
    setPriorityFilter('all');
    setCategoryFilter('all');
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-[-0.02em] text-slate-900">
            {isAdmin ? 'Tickets' : 'My Tickets'}
          </h1>
          <p className="text-[13px] text-slate-500 mt-0.5">
            {isAdmin
              ? 'Triage incoming requests, assign owners, and review pending approvals.'
              : 'Create support tickets and follow AI-assisted resolution progress.'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={loadTickets}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 shadow-card transition"
          >
            <RefreshCw className="h-3.5 w-3.5 text-slate-500" />
            Refresh
          </button>
          <button
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-indigo-700 transition"
          >
            <Plus className="h-3.5 w-3.5" />
            Create Ticket
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="rounded-xl bg-white border border-slate-200/90 shadow-card p-3">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
          <div className="md:col-span-5 relative">
            <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search ticket ID, subject, or order ID..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50/50 pl-9 pr-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/15"
            />
          </div>
          <div className="md:col-span-2">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 focus:border-indigo-500 focus:outline-none"
            >
              <option value="all">All Statuses</option>
              <option value="open">Open</option>
              <option value="pending_approval">Pending Approval</option>
              <option value="in_progress">In Progress</option>
              <option value="resolved">Resolved</option>
              <option value="closed">Closed</option>
            </select>
          </div>
          <div className="md:col-span-2">
            <select
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 focus:border-indigo-500 focus:outline-none"
            >
              <option value="all">All Priorities</option>
              <option value="urgent">Urgent</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
          </div>
          <div className="md:col-span-3 flex items-center gap-2">
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 focus:border-indigo-500 focus:outline-none"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c === 'all' ? 'All Categories' : c}
                </option>
              ))}
            </select>
            {hasFilters && (
              <button
                onClick={clearFilters}
                className="text-[11px] font-medium text-slate-500 hover:text-slate-900 px-1.5 whitespace-nowrap"
              >
                Reset
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="rounded-xl bg-white border border-slate-200/90 shadow-card overflow-hidden">
        {error ? (
          <div className="p-8 text-center">
            <AlertCircle className="h-6 w-6 text-rose-500 mx-auto mb-2" />
            <p className="text-xs font-medium text-slate-900">Unable to load tickets</p>
            <p className="text-xs text-slate-500 mt-1">{error}</p>
            <button
              onClick={loadTickets}
              className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Retry
            </button>
          </div>
        ) : loading ? (
          <div className="p-5 space-y-2.5 animate-pulse">
            {[...Array(6)].map((_, i) => (
              <div key={i} className="h-11 rounded-lg bg-slate-100/80" />
            ))}
          </div>
        ) : tickets.length === 0 ? (
          <div className="p-12 text-center">
            <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-slate-400 mb-3">
              <Inbox className="h-5 w-5" />
            </div>
            <h3 className="text-sm font-semibold text-slate-900">No matching tickets</h3>
            <p className="text-xs text-slate-500 mt-1">
              {hasFilters
                ? 'Try clearing or broadening your search filters.'
                : 'Create your first ticket to see automatic AI triage in action.'}
            </p>
            <div className="mt-4 flex items-center justify-center gap-2">
              {hasFilters && (
                <button
                  onClick={clearFilters}
                  className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Clear Filters
                </button>
              )}
              <button
                onClick={() => setCreateOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-700"
              >
                <Plus className="h-3.5 w-3.5" /> Create Ticket
              </button>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-medium text-slate-500">
                <tr>
                  <th className="px-5 py-2.5">Ticket</th>
                  {isAdmin && <th className="px-4 py-2.5">Customer</th>}
                  <th className="px-4 py-2.5">AI Insight</th>
                  <th className="px-4 py-2.5">Priority</th>
                  <th className="px-4 py-2.5">Status</th>
                  {isAdmin && <th className="px-4 py-2.5">Assignee</th>}
                  <th className="px-5 py-2.5 text-right">Updated</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {tickets.map((t) => (
                  <tr
                    key={t.id}
                    onClick={() => navigate(`/tickets/${t.id}`)}
                    className="hover:bg-slate-50/80 cursor-pointer transition"
                  >
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[11px] font-mono font-semibold text-slate-500">
                          {t.ticket_number}
                        </span>
                        {t.order_id && (
                          <span className="rounded bg-slate-100 px-1.5 py-[1px] text-[10px] font-mono text-slate-600">
                            {t.order_id}
                          </span>
                        )}
                        {t.pending_approvals_count > 0 && (
                          <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-800 ring-1 ring-inset ring-amber-200/80">
                            <ShieldAlert className="h-2.5 w-2.5" /> Approval
                          </span>
                        )}
                      </div>
                      <Link
                        to={`/tickets/${t.id}`}
                        onClick={(e) => e.stopPropagation()}
                        className="text-[13px] font-medium text-slate-900 hover:text-indigo-700 block mt-0.5 max-w-[300px] truncate"
                      >
                        {t.subject}
                      </Link>
                      <div className="text-[11px] text-slate-400 mt-0.5">{t.category}</div>
                    </td>
                    {isAdmin && (
                      <td className="px-4 py-3">
                        <div className="text-xs font-medium text-slate-800">
                          {t.customer.full_name}
                        </div>
                        <div className="text-[11px] text-slate-400">{t.customer.email}</div>
                      </td>
                    )}
                    <td className="px-4 py-3">
                      {t.ai_analysis ? (
                        <div className="flex flex-col gap-1 items-start">
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-violet-700">
                            <Sparkles className="h-3 w-3" />
                            {t.ai_analysis.predicted_category}
                          </span>
                          <SentimentBadge sentiment={t.ai_analysis.sentiment} />
                        </div>
                      ) : (
                        <span className="text-xs text-slate-300">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <PriorityBadge priority={t.priority} />
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={t.status} />
                    </td>
                    {isAdmin && (
                      <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap">
                        {t.assignee ? (
                          t.assignee.full_name
                        ) : (
                          <span className="text-slate-400">Unassigned</span>
                        )}
                      </td>
                    )}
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

      <CreateTicketModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreated={(created) => navigate(`/tickets/${created.id}`)}
      />
    </div>
  );
};
