import React, { useState, useEffect } from 'react';
import { X, CheckCircle2, Zap, ShieldAlert, UserCheck } from 'lucide-react';
import { Issue } from '../types';
import { showToast } from '../utils/toast';
import { SmartKbSuggestionsPanel } from './SmartKbSuggestionsPanel';

interface ResolveModalProps {
  isOpen: boolean;
  onClose: () => void;
  issue: Issue | null;
  cannedResponses: string[];
  issues?: Issue[];
  currentUserName?: string;
  onConfirmResolve: (issueId: string, reason: string, rootCause?: string, closedBy?: string) => void;
}

export const ResolveModal: React.FC<ResolveModalProps> = ({
  isOpen,
  onClose,
  issue,
  cannedResponses,
  issues = [],
  currentUserName = '',
  onConfirmResolve,
}) => {
  const [reason, setReason] = useState('');
  const [rootCause, setRootCause] = useState('');
  const [closedBy, setClosedBy] = useState('');

  useEffect(() => {
    if (!isOpen || !issue) return;
    setRootCause(issue.rootCause || '');
    setClosedBy(issue.closedBy || currentUserName || '');
  }, [isOpen, issue?.id, issue?.rootCause, issue?.closedBy, currentUserName]);

  if (!isOpen || !issue) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reason.trim()) {
      showToast('يرجى تحديد وكتابة سبب الحل والإجراء المتخذ لإغلاق التذكرة!', 'warning');
      return;
    }
    onConfirmResolve(
      issue.id,
      reason.trim(),
      rootCause.trim() || undefined,
      closedBy.trim() || currentUserName || undefined
    );
    setReason('');
    setRootCause('');
    setClosedBy('');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 dark:bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 w-full max-w-xl rounded-2xl shadow-xl overflow-hidden my-auto flex flex-col max-h-[90vh]">
        <div className="px-5 py-3.5 bg-slate-50 dark:bg-slate-950/60 border-b border-slate-200 dark:border-slate-800 flex justify-between items-center text-slate-900 dark:text-white shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-100 dark:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                تأكيد حل وإغلاق التذكرة {issue.id}
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">{issue.client}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white flex items-center justify-center transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-3.5 text-xs overflow-y-auto">
          {issues.length > 0 && (
            <SmartKbSuggestionsPanel
              queryText={`${issue.desc || ''} ${issue.tag || ''}`}
              category={issue.type}
              issues={issues}
              cannedResponses={cannedResponses}
              excludeIssueId={issue.id}
              mode="resolve"
              onApplySolutionText={(text) => setReason(text)}
            />
          )}

          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5 flex items-center gap-1.5">
              <Zap className="w-3.5 h-3.5 text-amber-500" />
              <span>اختر رداً سريعاً كسبب للحل أو اكتب السبب يدوياً:</span>
            </label>
            <select
              onChange={(e) => {
                if (e.target.value) setReason(e.target.value);
              }}
              className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 rounded-xl px-3 py-2 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500 mb-2"
            >
              <option value="">اختر رداً جاهزاً ومعتمداً...</option>
              {cannedResponses.map((res, i) => (
                <option key={i} value={res}>
                  {res}
                </option>
              ))}
            </select>

            <textarea
              rows={3}
              required
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="اكتب الإجراء الهندسي والتقني المعتمد الذي تم به حل البلاغ..."
              className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white rounded-xl p-3 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500 leading-relaxed"
            ></textarea>
          </div>

          {/* Standalone Root Cause field upon closing ticket */}
          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1.5 flex items-center gap-1.5">
              <ShieldAlert className="w-3.5 h-3.5 text-[#F36B32]" />
              <span>السبب الجذري (Root Cause)</span>
            </label>
            <textarea
              rows={2}
              value={rootCause}
              onChange={(e) => setRootCause(e.target.value)}
              placeholder="اكتب السبب الجذري للمشكلة عند إغلاق التذكرة (مثال: انتهاء مهلة بوابة الدفع / خلل في الإعدادات)..."
              dir="auto"
              className="w-full bg-slate-50 dark:bg-slate-800 border border-amber-300/80 dark:border-[#F36B32]/40 text-slate-900 dark:text-white rounded-xl p-3 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-[#F36B32]/60 leading-relaxed"
            />
          </div>

          {/* Who Closed the Ticket */}
          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1.5 flex items-center gap-1.5">
              <UserCheck className="w-3.5 h-3.5 text-emerald-500" />
              <span>أُغلقت بواسطة (Closed By)</span>
            </label>
            <input
              type="text"
              value={closedBy}
              onChange={(e) => setClosedBy(e.target.value)}
              placeholder="اسم المسؤول الذي أغلق التذكرة..."
              dir="auto"
              className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white rounded-xl px-3 py-2 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <div className="bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-900/50 p-2.5 rounded-xl text-[11px] text-emerald-800 dark:text-emerald-300">
            سيتم تحويل حالة التذكرة إلى <strong>تم الحل (Resolved)</strong> وإيقاف عداد الوقت وتوثيق الإجراء في السجل الزمني.
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-lg font-bold transition cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="submit"
              className="px-5 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg font-bold transition cursor-pointer"
            >
              تأكيد الحل والإغلاق
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
