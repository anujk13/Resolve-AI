import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Sparkles,
  ShieldCheck,
  User as UserIcon,
  Loader2,
  AlertCircle,
  ArrowRight,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';

export const LoginPage: React.FC = () => {
  const { login, register } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const user =
        mode === 'login'
          ? await login(email.trim(), password)
          : await register(fullName.trim(), email.trim(), password);
      notify(`Welcome${mode === 'register' ? '' : ' back'}, ${user.full_name}.`, 'success');
      navigate(user.role === 'admin' ? '/dashboard' : '/tickets');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Sign-in failed. Confirm the backend server is running and try again.',
      );
    } finally {
      setLoading(false);
    }
  };

  const fillDemo = (role: 'admin' | 'customer') => {
    setMode('login');
    setError('');
    if (role === 'admin') {
      setEmail('admin@resolveai.demo');
      setPassword('Admin@12345');
    } else {
      setEmail('customer@resolveai.demo');
      setPassword('Customer@12345');
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] bg-subtle-grid flex flex-col items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-[400px] space-y-6">
        {/* Minimal centered brand mark */}
        <div className="flex flex-col items-center text-center">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-900 text-white shadow-sm mb-3.5">
            <Sparkles className="h-5 w-5 text-violet-300" />
          </div>
          <h1 className="text-xl font-semibold tracking-[-0.02em] text-slate-900">
            {mode === 'login' ? 'Sign in to ResolveAI' : 'Create your account'}
          </h1>
          <p className="text-[13px] text-slate-500 mt-1">
            {mode === 'login'
              ? 'Customer support automation & approval workspace'
              : 'Get instant policy answers and track your tickets'}
          </p>
        </div>

        {/* Minimal auth card */}
        <div className="rounded-xl bg-white border border-slate-200/90 p-6 shadow-card">
          {/* Segmented mode toggle */}
          <div className="grid grid-cols-2 rounded-lg bg-slate-100 p-0.5 mb-5">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError('');
              }}
              className={`rounded-md py-1.5 text-xs font-medium transition ${
                mode === 'login'
                  ? 'bg-white text-slate-900 shadow-card'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError('');
                setEmail('');
                setPassword('');
              }}
              className={`rounded-md py-1.5 text-xs font-medium transition ${
                mode === 'register'
                  ? 'bg-white text-slate-900 shadow-card'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              Create Account
            </button>
          </div>

          {error && (
            <div className="mb-4 flex items-start gap-2 rounded-lg bg-rose-50 border border-rose-200 px-3 py-2.5 text-xs text-rose-700">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3.5">
            {mode === 'register' && (
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Jordan Ellis"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/15"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Work Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@company.com"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/15"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Password</label>
              <input
                type="password"
                required
                minLength={mode === 'register' ? 6 : 1}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/15"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full mt-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-indigo-600 py-2.5 text-[13px] font-medium text-white hover:bg-indigo-700 disabled:opacity-60 transition"
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  {mode === 'login' ? 'Signing in...' : 'Creating account...'}
                </>
              ) : (
                <>
                  {mode === 'login' ? 'Sign in to Workspace' : 'Create Customer Account'}
                  <ArrowRight className="h-3.5 w-3.5" />
                </>
              )}
            </button>
          </form>

          {/* Clearly labeled one-click demo fill buttons */}
          <div className="mt-5 pt-4 border-t border-slate-100">
            <p className="text-[11px] font-medium text-slate-400 text-center mb-2.5">
              One-click demo credentials
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => fillDemo('admin')}
                className="flex flex-col items-start rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 hover:border-indigo-300 hover:bg-indigo-50/40 transition text-left"
              >
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                  <ShieldCheck className="h-3.5 w-3.5 text-indigo-600" />
                  Demo Admin
                </span>
                <span className="text-[10px] text-slate-400 truncate w-full mt-0.5">
                  admin@resolveai.demo
                </span>
              </button>
              <button
                type="button"
                onClick={() => fillDemo('customer')}
                className="flex flex-col items-start rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 hover:border-slate-300 hover:bg-slate-100/70 transition text-left"
              >
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                  <UserIcon className="h-3.5 w-3.5 text-slate-500" />
                  Demo Customer
                </span>
                <span className="text-[10px] text-slate-400 truncate w-full mt-0.5">
                  customer@resolveai.demo
                </span>
              </button>
            </div>
          </div>
        </div>

        <p className="text-center text-[11px] text-slate-400">
          Human-in-the-loop AI triage • FastAPI • LangGraph • ChromaDB
        </p>
      </div>
    </div>
  );
};
