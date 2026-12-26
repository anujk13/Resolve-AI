import React, { useCallback, useEffect, useState } from 'react';
import {
  BookOpen,
  Upload,
  Plus,
  Trash2,
  FileText,
  X,
  Loader2,
  Eye,
  Database,
  AlertCircle,
  RefreshCw,
} from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import type { KnowledgeDocument, KnowledgeDocumentDetail } from '../types';
import { formatRelativeDate } from '../components/Badges';

const DOC_CATEGORIES = [
  'Billing & Refunds',
  'Shipping & Delivery',
  'Security & Account',
  'Technical Support',
  'Policies',
];

export const KnowledgeBasePage: React.FC = () => {
  const { isAdmin } = useAuth();
  const { notify } = useToast();

  const [docs, setDocs] = useState<KnowledgeDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedDoc, setSelectedDoc] = useState<KnowledgeDocumentDetail | null>(null);
  const [modalMode, setModalMode] = useState<'none' | 'upload' | 'text'>('none');

  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Policies');
  const [content, setContent] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadDocs = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await api.knowledge.list();
      setDocs(data);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not load knowledge base documents. Verify the backend is running.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDocs();
  }, [loadDocs]);

  const openDocPreview = async (docId: number) => {
    try {
      const full = await api.knowledge.get(docId);
      setSelectedDoc(full);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to load document content.', 'error');
    }
  };

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) return;
    setSubmitting(true);
    try {
      await api.knowledge.upload(file, title.trim(), category);
      notify('Policy uploaded and indexed into ChromaDB.', 'success');
      setFile(null);
      setTitle('');
      setModalMode('none');
      loadDocs();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Upload failed.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateText = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.knowledge.createText({
        title: title.trim(),
        category,
        content: content.trim(),
      });
      notify('Policy published and indexed into ChromaDB.', 'success');
      setTitle('');
      setContent('');
      setModalMode('none');
      loadDocs();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to publish policy.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (doc: KnowledgeDocument) => {
    if (!window.confirm(`Delete "${doc.title}" and remove its vector chunks from ChromaDB?`)) return;
    try {
      await api.knowledge.delete(doc.id);
      notify(`Deleted "${doc.title}".`, 'info');
      if (selectedDoc?.id === doc.id) setSelectedDoc(null);
      loadDocs();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to delete document.', 'error');
    }
  };

  const totalChunks = docs.reduce((sum, d) => sum + d.chunk_count, 0);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-[-0.02em] text-slate-900">
            Knowledge Base
          </h1>
          <p className="text-[13px] text-slate-500 mt-0.5 tabular-nums">
            {docs.length} polic{docs.length === 1 ? 'y' : 'ies'} • {totalChunks} vector chunks indexed in ChromaDB
          </p>
        </div>
        {isAdmin && (
          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                setTitle('');
                setContent('');
                setModalMode('text');
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 shadow-card transition"
            >
              <Plus className="h-3.5 w-3.5" />
              New Policy
            </button>
            <button
              onClick={() => {
                setTitle('');
                setFile(null);
                setModalMode('upload');
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-indigo-700 transition"
            >
              <Upload className="h-3.5 w-3.5" />
              Upload Policy
            </button>
          </div>
        )}
      </div>

      {error ? (
        <div className="rounded-xl bg-white border border-rose-200 p-8 text-center shadow-card">
          <AlertCircle className="h-6 w-6 text-rose-500 mx-auto mb-2" />
          <p className="text-xs font-medium text-slate-900">Unable to load policies</p>
          <p className="text-xs text-slate-500 mt-1">{error}</p>
          <button
            onClick={loadDocs}
            className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Retry
          </button>
        </div>
      ) : loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 animate-pulse">
          {[...Array(6)].map((_, i) => (
            <div key={i} className="h-40 rounded-xl bg-white border border-slate-200" />
          ))}
        </div>
      ) : docs.length === 0 ? (
        <div className="rounded-xl bg-white border border-slate-200/90 p-12 text-center shadow-card">
          <BookOpen className="h-7 w-7 text-slate-300 mx-auto mb-2.5" />
          <p className="text-sm font-medium text-slate-800">No policies indexed yet</p>
          <p className="text-xs text-slate-500 mt-1">
            {isAdmin
              ? 'Upload a markdown, text, or PDF policy to ground RAG answers.'
              : 'Ask an administrator to upload company policy documents.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {docs.map((doc) => (
            <div
              key={doc.id}
              className="rounded-xl bg-white border border-slate-200/90 shadow-card p-4 flex flex-col justify-between hover:border-slate-300 transition"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
                    <FileText className="h-4 w-4" />
                  </div>
                  <div className="flex items-center gap-1.5">
                    {doc.is_seeded && (
                      <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500">
                        Built-in
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1 rounded-md bg-violet-50 px-1.5 py-0.5 text-[10px] font-medium text-violet-700 ring-1 ring-inset ring-violet-200/70 tabular-nums">
                      <Database className="h-2.5 w-2.5" />
                      {doc.chunk_count}
                    </span>
                  </div>
                </div>
                <h3 className="text-[13px] font-semibold text-slate-900 mt-3">{doc.title}</h3>
                <div className="text-[11px] font-medium text-slate-500 mt-0.5">{doc.category}</div>
                <p className="text-xs text-slate-500 mt-2 line-clamp-3 leading-relaxed">
                  {doc.preview}
                </p>
              </div>
              <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                <span className="text-[11px] font-mono text-slate-400 truncate pr-2">
                  {doc.filename} • {formatRelativeDate(doc.updated_at)}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => openDocPreview(doc.id)}
                    className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-900 transition"
                    title="Preview policy"
                  >
                    <Eye className="h-3.5 w-3.5" />
                  </button>
                  {isAdmin && (
                    <button
                      onClick={() => handleDelete(doc)}
                      className="rounded-md p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition"
                      title="Delete policy"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Preview Modal */}
      {selectedDoc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-[2px]"
            onClick={() => setSelectedDoc(null)}
          />
          <div className="relative z-10 w-full max-w-2xl max-h-[82vh] flex flex-col rounded-xl bg-white shadow-elevated border border-slate-200 overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-100">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">{selectedDoc.title}</h2>
                <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                  {selectedDoc.filename} • {selectedDoc.category} • {selectedDoc.chunk_count} indexed chunks
                </p>
              </div>
              <button
                onClick={() => setSelectedDoc(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto text-[13px] text-slate-700 whitespace-pre-wrap leading-relaxed">
              {selectedDoc.content}
            </div>
          </div>
        </div>
      )}

      {/* Upload / Text Create Modal */}
      {modalMode !== 'none' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-[2px]"
            onClick={() => setModalMode('none')}
          />
          <div className="relative z-10 w-full max-w-lg rounded-xl bg-white shadow-elevated border border-slate-200 overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-100">
              <h2 className="text-sm font-semibold text-slate-900">
                {modalMode === 'upload' ? 'Upload Policy Document' : 'Publish New Policy'}
              </h2>
              <button
                onClick={() => setModalMode('none')}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={modalMode === 'upload' ? handleUpload : handleCreateText}
              className="p-5 space-y-4"
            >
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">Title</label>
                <input
                  type="text"
                  required={modalMode === 'text'}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Enterprise SLA Addendum"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/15"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">Category</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                >
                  {DOC_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              {modalMode === 'upload' ? (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    File (.md, .txt, .pdf, .csv, .json — max 5 MB)
                  </label>
                  <input
                    type="file"
                    required
                    accept=".md,.txt,.pdf,.csv,.json"
                    onChange={(e) => setFile(e.target.files?.[0] || null)}
                    className="w-full rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-4 text-xs text-slate-600 file:mr-3 file:rounded-md file:border-0 file:bg-slate-900 file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-white hover:file:bg-slate-800"
                  />
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Policy Content
                  </label>
                  <textarea
                    required
                    minLength={20}
                    rows={7}
                    value={content}
                    onChange={(e) => setContent(e.target.value)}
                    placeholder="Write or paste your company policy in Markdown or plain text..."
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/15 resize-none"
                  />
                </div>
              )}

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setModalMode('none')}
                  className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting || (modalMode === 'upload' && !file)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
                >
                  {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  {modalMode === 'upload' ? 'Upload Policy' : 'Publish Policy'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
