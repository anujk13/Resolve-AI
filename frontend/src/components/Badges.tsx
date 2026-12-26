import React from 'react';
import type { TicketPriority, TicketStatus } from '../types';

export const StatusBadge: React.FC<{ status: TicketStatus | string }> = ({ status }) => {
  const styles: Record<string, string> = {
    open: 'bg-slate-100 text-slate-700 ring-slate-200',
    in_progress: 'bg-indigo-50 text-indigo-700 ring-indigo-200/80',
    pending_approval: 'bg-amber-50 text-amber-800 ring-amber-300/80',
    resolved: 'bg-emerald-50 text-emerald-700 ring-emerald-200/80',
    closed: 'bg-slate-50 text-slate-500 ring-slate-200',
    pending: 'bg-amber-50 text-amber-800 ring-amber-300/80',
    approved: 'bg-emerald-50 text-emerald-700 ring-emerald-200/80',
    rejected: 'bg-rose-50 text-rose-700 ring-rose-200/80',
  };
  const dotColors: Record<string, string> = {
    open: 'bg-slate-500',
    in_progress: 'bg-indigo-500',
    pending_approval: 'bg-amber-500',
    resolved: 'bg-emerald-500',
    closed: 'bg-slate-400',
    pending: 'bg-amber-500',
    approved: 'bg-emerald-500',
    rejected: 'bg-rose-500',
  };
  const label = status.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset whitespace-nowrap ${
        styles[status] || styles.open
      }`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${dotColors[status] || dotColors.open}`} />
      {label}
    </span>
  );
};

export const PriorityBadge: React.FC<{ priority: TicketPriority | string }> = ({ priority }) => {
  const styles: Record<string, string> = {
    urgent: 'bg-rose-50 text-rose-700 ring-rose-200/80',
    high: 'bg-amber-50 text-amber-800 ring-amber-200/80',
    medium: 'bg-slate-100 text-slate-700 ring-slate-200',
    low: 'bg-slate-50 text-slate-500 ring-slate-200/80',
  };
  const dotColors: Record<string, string> = {
    urgent: 'bg-rose-500',
    high: 'bg-amber-500',
    medium: 'bg-slate-500',
    low: 'bg-slate-300',
  };
  const label = priority.charAt(0).toUpperCase() + priority.slice(1);
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset whitespace-nowrap ${
        styles[priority] || styles.low
      }`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${dotColors[priority] || dotColors.low}`} />
      {label}
    </span>
  );
};

export const SentimentBadge: React.FC<{ sentiment: string }> = ({ sentiment }) => {
  const styles: Record<string, string> = {
    angry: 'bg-rose-50 text-rose-700 ring-rose-200/80',
    urgent: 'bg-rose-50 text-rose-700 ring-rose-200/80',
    frustrated: 'bg-amber-50 text-amber-800 ring-amber-200/80',
    neutral: 'bg-slate-100 text-slate-600 ring-slate-200',
    positive: 'bg-emerald-50 text-emerald-700 ring-emerald-200/80',
  };
  const label = sentiment.charAt(0).toUpperCase() + sentiment.slice(1);
  return (
    <span
      className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset whitespace-nowrap ${
        styles[sentiment] || styles.neutral
      }`}
    >
      {label}
    </span>
  );
};

export const AIBadge: React.FC<{ label?: string }> = ({ label = 'AI Insight' }) => (
  <span className="inline-flex items-center gap-1 rounded-md bg-violet-50 px-2 py-0.5 text-[11px] font-medium text-violet-700 ring-1 ring-inset ring-violet-200/80 whitespace-nowrap">
    {label}
  </span>
);

export function formatActionLabel(actionType: string): string {
  const map: Record<string, string> = {
    issue_refund: 'Refund Request',
    issue_credit: 'Store Credit',
    cancel_subscription: 'Cancellation',
    escalate_security: 'Security Escalation',
  };
  return map[actionType] || actionType.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

export function formatApproveButtonLabel(actionType: string): string {
  const map: Record<string, string> = {
    issue_refund: 'Approve Refund',
    issue_credit: 'Approve Credit',
    cancel_subscription: 'Approve Cancellation',
    escalate_security: 'Approve Escalation',
  };
  return map[actionType] || 'Approve Action';
}

export function formatRelativeDate(iso: string): string {
  const date = new Date(iso);
  const diffMs = Date.now() - date.getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}
