import React, { useRef, useState } from 'react';
import {
  Send,
  Sparkles,
  BookOpen,
  AlertTriangle,
  FileText,
  ChevronDown,
  RotateCcw,
} from 'lucide-react';
import { api } from '../services/api';
import { useToast } from '../hooks/useToast';
import type { RAGSource } from '../types';

interface ChatTurn {
  id: number;
  role: 'user' | 'assistant';
  content: string;
  sources?: RAGSource[];
  sufficient_context?: boolean;
  model_name?: string;
}

const STARTER_QUESTIONS = [
  {
    title: 'Refund window & timelines',
    prompt: 'What is your refund window and how long do card refunds take?',
  },
  {
    title: 'Duplicate billing charges',
    prompt: 'How do you handle duplicate charges on billing?',
  },
  {
    title: 'Lost or delayed packages',
    prompt: 'What happens if my package is lost or delayed?',
  },
  {
    title: 'GDPR data deletion',
    prompt: 'How do I request deletion of my personal data (GDPR)?',
  },
  {
    title: 'Test guardrail (unknown topic)',
    prompt: 'What is your policy on Mars colony teleportation refunds?',
  },
];

export const AssistantPage: React.FC = () => {
  const { notify } = useToast();
  const [messages, setMessages] = useState<ChatTurn[]>([]);
  const [expandedCitations, setExpandedCitations] = useState<Record<string, boolean>>({});
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  const toggleCitation = (turnId: number, idx: number) => {
    const key = `${turnId}-${idx}`;
    setExpandedCitations((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const sendQuestion = async (text: string) => {
    const q = text.trim();
    if (!q || loading) return;

    const userTurn: ChatTurn = { id: Date.now(), role: 'user', content: q };
    setMessages((prev) => [...prev, userTurn]);
    setInput('');
    setLoading(true);
    setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 40);

    try {
      const res = await api.chat.ask(
        q,
        messages.slice(-6).map((m) => ({ role: m.role, content: m.content })),
      );
      setMessages((prev) => [
        ...prev,
        {
          id: Date.now() + 1,
          role: 'assistant',
          content: res.answer,
          sources: res.sources,
          sufficient_context: res.sufficient_context,
          model_name: res.model_name,
        },
      ]);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Policy assistant request failed.', 'error');
    } finally {
      setLoading(false);
      setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 80);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    sendQuestion(input);
  };

  const renderMarkdownLines = (text: string) =>
    text.split('\n').map((line, i) => {
      if (!line.trim()) return <div key={i} className="h-1.5" />;
      const parts = line.split(/(\*\*.*?\*\*)/g);
      return (
        <p key={i} className="leading-relaxed">
          {parts.map((part, idx) =>
            part.startsWith('**') && part.endsWith('**') ? (
              <strong key={idx} className="font-semibold text-slate-900">
                {part.slice(2, -2)}
              </strong>
            ) : (
              <span key={idx}>{part}</span>
            ),
          )}
        </p>
      );
    });

  return (
    <div className="flex flex-col h-[calc(100vh-5rem)] max-h-[840px] space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-[-0.02em] text-slate-900">
            Policy Assistant
          </h1>
          <p className="text-[13px] text-slate-500 mt-0.5">
            Grounded Q&amp;A over your ChromaDB knowledge base with strict source citations.
          </p>
        </div>
        {messages.length > 0 && (
          <button
            onClick={() => {
              setMessages([]);
              setExpandedCitations({});
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900 shadow-card transition"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            New Chat
          </button>
        )}
      </div>

      {/* Main chat surface */}
      <div className="flex-1 rounded-xl bg-white border border-slate-200/90 shadow-card flex flex-col overflow-hidden min-h-0">
        <div className="flex-1 overflow-y-auto px-5 py-6 sm:px-8 space-y-6">
          {messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center max-w-xl mx-auto text-center py-8">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-violet-50 border border-violet-200/80 text-violet-600 mb-4">
                <Sparkles className="h-5 w-5" />
              </div>
              <h2 className="text-base font-semibold tracking-tight text-slate-900">
                Ask anything about company policies
              </h2>
              <p className="text-xs text-slate-500 mt-1.5 max-w-md leading-relaxed">
                Answers come strictly from verified policy documents in ChromaDB. If information is missing, I will tell you instead of guessing.
              </p>

              <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-2.5 w-full text-left">
                {STARTER_QUESTIONS.map((item) => (
                  <button
                    key={item.prompt}
                    type="button"
                    onClick={() => sendQuestion(item.prompt)}
                    className="group rounded-xl border border-slate-200/90 bg-slate-50/50 px-3.5 py-3 hover:border-indigo-300 hover:bg-indigo-50/30 transition"
                  >
                    <div className="text-xs font-semibold text-slate-800 group-hover:text-indigo-700">
                      {item.title}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5 line-clamp-1">
                      {item.prompt}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((m) => (
              <div
                key={m.id}
                className={`flex gap-3 ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                {m.role === 'assistant' && (
                  <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-violet-100 text-violet-700 mt-0.5">
                    <Sparkles className="h-3.5 w-3.5" />
                  </div>
                )}

                <div
                  className={`max-w-2xl space-y-2 ${
                    m.role === 'user' ? 'flex flex-col items-end' : 'flex-1 min-w-0'
                  }`}
                >
                  <div
                    className={`rounded-xl px-4 py-3 text-[13px] ${
                      m.role === 'user'
                        ? 'bg-slate-900 text-white'
                        : m.sufficient_context === false
                          ? 'bg-amber-50/80 border border-amber-200 text-amber-950'
                          : 'bg-slate-50/80 border border-slate-200/80 text-slate-700'
                    }`}
                  >
                    {m.sufficient_context === false && (
                      <div className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-800 mb-1.5">
                        <AlertTriangle className="h-3.5 w-3.5" />
                        Insufficient Policy Context
                      </div>
                    )}
                    <div className="space-y-1">{renderMarkdownLines(m.content)}</div>
                  </div>

                  {/* Expandable source citation pills */}
                  {m.sources && m.sources.length > 0 && (
                    <div className="space-y-2 pt-0.5">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400 mr-1">
                          <BookOpen className="h-3 w-3" />
                          Sources
                        </span>
                        {m.sources.map((src, idx) => {
                          const key = `${m.id}-${idx}`;
                          const open = Boolean(expandedCitations[key]);
                          return (
                            <button
                              key={key}
                              type="button"
                              onClick={() => toggleCitation(m.id, idx)}
                              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
                                open
                                  ? 'border-violet-300 bg-violet-50 text-violet-800'
                                  : 'border-slate-200 bg-white text-slate-600 hover:border-violet-200 hover:text-violet-700'
                              }`}
                            >
                              <FileText className="h-3 w-3 text-violet-500" />
                              <span>{src.title}</span>
                              <span className="text-[10px] text-slate-400 tabular-nums">
                                {Math.round(src.score * 100)}%
                              </span>
                              <ChevronDown
                                className={`h-3 w-3 text-slate-400 transition-transform ${
                                  open ? 'rotate-180' : ''
                                }`}
                              />
                            </button>
                          );
                        })}
                      </div>

                      {m.sources.map((src, idx) => {
                        const key = `${m.id}-${idx}`;
                        if (!expandedCitations[key]) return null;
                        return (
                          <div
                            key={`detail-${key}`}
                            className="rounded-lg border border-violet-200/80 bg-violet-50/40 px-3.5 py-2.5 text-xs text-slate-700"
                          >
                            <div className="flex items-center justify-between gap-2 mb-1">
                              <span className="font-semibold text-violet-900">{src.title}</span>
                              <span className="text-[10px] font-mono text-slate-400">
                                {src.filename}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-600 leading-relaxed">
                              {src.snippet}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            ))
          )}

          {/* Crisp typing indicator */}
          {loading && (
            <div className="flex items-center gap-3">
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-violet-100 text-violet-700">
                <Sparkles className="h-3.5 w-3.5" />
              </div>
              <div className="rounded-xl bg-slate-50 border border-slate-200/80 px-4 py-3 inline-flex items-center gap-2">
                <span className="flex gap-1">
                  <span className="h-1.5 w-1.5 rounded-full bg-violet-500 animate-bounce [animation-delay:-0.2s]" />
                  <span className="h-1.5 w-1.5 rounded-full bg-violet-500 animate-bounce [animation-delay:-0.1s]" />
                  <span className="h-1.5 w-1.5 rounded-full bg-violet-500 animate-bounce" />
                </span>
                <span className="text-xs text-slate-500">Searching policies...</span>
              </div>
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        {/* Sticky Composer */}
        <form
          onSubmit={handleSubmit}
          className="border-t border-slate-100 bg-white p-3.5 flex items-center gap-2.5"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about refunds, shipping, cancellations, security..."
            className="flex-1 rounded-lg border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-[13px] text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/15"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2.5 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50 transition shrink-0"
          >
            <Send className="h-3.5 w-3.5" />
            Send Question
          </button>
        </form>
      </div>
    </div>
  );
};
