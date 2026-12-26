import React, { useEffect, useState } from 'react';
import {
  Cpu,
  Package,
  KeyRound,
  CheckCircle2,
  User as UserIcon,
  ShieldCheck,
} from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../hooks/useAuth';
import type { HealthStatus, SampleOrder } from '../types';

export const SettingsPage: React.FC = () => {
  const { user, isAdmin } = useAuth();
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [orders, setOrders] = useState<SampleOrder[]>([]);

  useEffect(() => {
    api.health().then(setHealth).catch(() => null);
    api.tickets
      .sampleOrders()
      .then((res) => setOrders(res.orders))
      .catch(() => null);
  }, []);

  return (
    <div className="space-y-5 max-w-4xl">
      <div>
        <h1 className="text-xl font-semibold tracking-[-0.02em] text-slate-900">Settings</h1>
        <p className="text-[13px] text-slate-500 mt-0.5">
          Account profile, live AI runtime configuration, and test order references.
        </p>
      </div>

      {/* Account */}
      <section className="rounded-xl bg-white border border-slate-200/90 shadow-card p-5">
        <div className="flex items-center gap-2.5 mb-4">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
            {isAdmin ? <ShieldCheck className="h-4 w-4 text-indigo-600" /> : <UserIcon className="h-4 w-4" />}
          </div>
          <div>
            <h2 className="text-[13px] font-semibold text-slate-900">Account Profile</h2>
            <p className="text-[11px] text-slate-500">Signed in with JWT bearer session</p>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="rounded-lg bg-slate-50/80 p-3 border border-slate-100">
            <div className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
              Full Name
            </div>
            <div className="mt-1 text-xs font-semibold text-slate-900">{user?.full_name}</div>
          </div>
          <div className="rounded-lg bg-slate-50/80 p-3 border border-slate-100">
            <div className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
              Email
            </div>
            <div className="mt-1 text-xs font-medium text-slate-900 truncate">{user?.email}</div>
          </div>
          <div className="rounded-lg bg-slate-50/80 p-3 border border-slate-100">
            <div className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
              Role
            </div>
            <div className="mt-1 text-xs font-semibold text-indigo-700 capitalize">
              {user?.role}
            </div>
          </div>
        </div>
      </section>

      {/* AI Runtime */}
      <section className="rounded-xl bg-white border border-slate-200/90 shadow-card p-5 space-y-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-violet-50 text-violet-600">
            <Cpu className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-[13px] font-semibold text-slate-900">AI &amp; RAG Runtime</h2>
            <p className="text-[11px] text-slate-500">
              API keys are stored exclusively on the backend and never exposed to the browser.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
          <div className="rounded-lg border border-slate-200/80 px-3.5 py-2.5 flex items-center justify-between">
            <span className="text-slate-500">Backend API</span>
            <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
              <CheckCircle2 className="h-3.5 w-3.5" /> {health ? 'Connected' : 'Checking...'}
            </span>
          </div>
          <div className="rounded-lg border border-slate-200/80 px-3.5 py-2.5 flex items-center justify-between">
            <span className="text-slate-500">LLM Engine</span>
            <span className="font-medium text-slate-900">{health?.llm_mode || '—'}</span>
          </div>
          <div className="rounded-lg border border-slate-200/80 px-3.5 py-2.5 flex items-center justify-between">
            <span className="text-slate-500">Embeddings</span>
            <span className="font-mono text-[11px] font-medium text-slate-800 truncate max-w-[200px]">
              {health?.embedding_backend || '—'}
            </span>
          </div>
          <div className="rounded-lg border border-slate-200/80 px-3.5 py-2.5 flex items-center justify-between">
            <span className="text-slate-500">Workflow</span>
            <span className="font-medium text-slate-900">LangGraph 7-Node</span>
          </div>
        </div>

        <div className="rounded-lg bg-slate-50 border border-slate-200/80 p-3.5 text-xs text-slate-600 flex items-start gap-2.5">
          <KeyRound className="h-4 w-4 text-slate-400 shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            Set <code className="rounded bg-white px-1.5 py-0.5 border border-slate-200 font-mono text-[11px]">GEMINI_API_KEY</code> in{' '}
            <code className="rounded bg-white px-1.5 py-0.5 border border-slate-200 font-mono text-[11px]">backend/.env</code> and restart the backend to enable live Google Gemini responses.
          </p>
        </div>
      </section>

      {/* Simulated Orders Reference */}
      <section className="rounded-xl bg-white border border-slate-200/90 shadow-card overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100 flex items-center gap-2.5">
          <Package className="h-4 w-4 text-slate-400" />
          <div>
            <h2 className="text-[13px] font-semibold text-slate-900">
              Simulated Orders (Agent Tool Test Reference)
            </h2>
            <p className="text-[11px] text-slate-500">
              Include any Order ID in a ticket to trigger order lookup and refund eligibility checks.
            </p>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-medium text-slate-500">
              <tr>
                <th className="px-5 py-2.5">Order ID</th>
                <th className="px-4 py-2.5">Item</th>
                <th className="px-4 py-2.5">Amount</th>
                <th className="px-4 py-2.5">Age</th>
                <th className="px-5 py-2.5">Expected Behavior</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {orders.map((o) => (
                <tr key={o.order_id} className="hover:bg-slate-50/70">
                  <td className="px-5 py-2.5 font-mono font-semibold text-indigo-600">
                    {o.order_id}
                  </td>
                  <td className="px-4 py-2.5 font-medium text-slate-800">{o.item}</td>
                  <td className="px-4 py-2.5 font-semibold text-slate-900 tabular-nums">
                    ${o.amount?.toFixed(2)}
                  </td>
                  <td className="px-4 py-2.5 text-slate-600 tabular-nums">
                    {o.days_since_purchase}d
                  </td>
                  <td className="px-5 py-2.5 text-slate-600">
                    {o.duplicate_charge_detected
                      ? 'Duplicate charge (eligible for refund approval)'
                      : o.already_refunded
                        ? 'Already refunded'
                        : o.status === 'in_transit'
                          ? 'In transit shipment'
                          : (o.days_since_purchase ?? 0) <= 30
                            ? 'Within 30-day window (approval required)'
                            : 'Outside 30-day window'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
