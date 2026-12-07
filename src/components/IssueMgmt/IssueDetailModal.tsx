import React, { useState, useEffect } from 'react';
import { X, Clock, User, CheckCircle, AlertTriangle, ShieldCheck, Plus, FileText, ArrowRight, Save, History, Trash2 } from 'lucide-react';
import { ManagedIssue, IssueMgmtStatus } from '../../types/issueMgmt';
import { ConfirmActionModal } from '../ConfirmActionModal';

interface IssueDetailModalProps {
  issue: ManagedIssue | null;
  isOpen: boolean;
  onClose: () => void;
  onUpdateIssue: (updated: ManagedIssue) => void;
  onDeleteIssue?: (id: string) => void;
  currentActorName: string;
}

const ALL_STATUSES: IssueMgmtStatus[] = [
  'Open',
  'In Progress',
  'Pending',
  'Waiting for External Party',
  'Escalated',
  'Resolved',
  'Closed'
];

export const IssueDetailModal: React.FC<IssueDetailModalProps> = ({
  issue,
  isOpen,
  onClose,
  onUpdateIssue,
  onDeleteIssue,
  currentActorName,
}) => {
  const [serviceName, setServiceName] = useState(issue?.serviceName || '');
  const [description, setDescription] = useState(issue?.description || '');
  const [lastAction, setLastAction] = useState(issue?.lastAction || '');
  const [lastHandler, setLastHandler] = useState(issue?.lastHandler || '');
  const [status, setStatus] = useState<IssueMgmtStatus>(issue?.status || 'Open');
  const [nextStep, setNextStep] = useState(issue?.nextStep || '');
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  
  // New note input for history
  const [newNote, setNewNote] = useState('');
  const [newActionUpdate, setNewActionUpdate] = useState('');

  useEffect(() => {
    if (issue) {
      setServiceName(issue.serviceName);
      setDescription(issue.description);
      setLastAction(issue.lastAction);
      setLastHandler(issue.lastHandler);
      setStatus(issue.status);
      setNextStep(issue.nextStep);
      setNewNote('');
      setNewActionUpdate('');
      setShowDeleteConfirm(false);
    }
  }, [issue]);

  if (!isOpen || !issue) return null;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();

    const nowStr = new Date().toISOString().replace('T', ' ').substring(0, 16);
    let updatedHistory = [...issue.history];

    if (newActionUpdate.trim() || newNote.trim() || status !== issue.status || lastAction !== issue.lastAction) {
      updatedHistory.unshift({
        id: `H-${Date.now()}`,
        timestamp: nowStr,
        actor: currentActorName,
        action: newActionUpdate.trim() || lastAction,
        status: status,
        notes: newNote.trim() || undefined
      });
    }

    const updatedIssue: ManagedIssue = {
      ...issue,
      serviceName,
      description,
      lastAction: newActionUpdate.trim() || lastAction,
      lastTimeUpdate: nowStr,
      lastHandler,
      status,
      nextStep,
      history: updatedHistory
    };

    onUpdateIssue(updatedIssue);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-4xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between bg-slate-950/60">
          <div className="flex items-center gap-3">
            <span className="px-3 py-1 rounded-xl bg-indigo-500/15 border border-indigo-500/30 text-indigo-400 font-mono font-bold text-xs">
              {issue.id}
            </span>
            <div>
              <h3 className="text-base font-bold text-white">تفاصيل المشكلة والخدمة</h3>
              <p className="text-xs text-slate-400">{issue.serviceName}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-slate-800 hover:bg-slate-700 text-slate-300 flex items-center justify-center transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form & History Body */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1">
          <form id="issue-detail-form" onSubmit={handleSave} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Service / System */}
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1">الخدمة / النظام (Issue Service / System)</label>
                <input
                  type="text"
                  required
                  value={serviceName}
                  onChange={(e) => setServiceName(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white text-xs focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              {/* Status */}
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1">الحالة (Status)</label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as IssueMgmtStatus)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white text-xs focus:ring-2 focus:ring-indigo-500"
                >
                  {ALL_STATUSES.map((st) => (
                    <option key={st} value={st}>{st}</option>
                  ))}
                </select>
              </div>
            </div>

            {/* Description */}
            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1">وصف المشكلة (Issue Description)</label>
              <textarea
                rows={3}
                required
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-white text-xs focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Last Handler */}
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1">المسؤول عن المتابعة (Last Handler)</label>
                <input
                  type="text"
                  required
                  value={lastHandler}
                  onChange={(e) => setLastHandler(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white text-xs focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              {/* Next Step */}
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1">الخطوة القادمة (Next Step)</label>
                <input
                  type="text"
                  value={nextStep}
                  onChange={(e) => setNextStep(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white text-xs focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            </div>

            {/* Last Action Update / New Note */}
            <div className="p-4 rounded-2xl bg-slate-950/60 border border-slate-800 space-y-3">
              <h4 className="text-xs font-bold text-indigo-400 flex items-center gap-1.5">
                <Plus className="w-3.5 h-3.5" />
                <span>إضافة تحديث جديد وتوثيق الإجراء الحالي</span>
              </h4>

              <div>
                <label className="block text-xs text-slate-400 mb-1">آخر إجراء (Last Action Update):</label>
                <input
                  type="text"
                  placeholder="اكتب الإجراء الأخير الذي تم تنفيذه..."
                  value={newActionUpdate}
                  onChange={(e) => setNewActionUpdate(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-white text-xs"
                />
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">ملاحظات إضافية (Notes / Comments):</label>
                <textarea
                  rows={2}
                  placeholder="ملاحظات تفصيلية أو مراجع للمتابعة..."
                  value={newNote}
                  onChange={(e) => setNewNote(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-800 rounded-xl p-2.5 text-white text-xs"
                />
              </div>
            </div>
          </form>

          {/* History & Timeline Section */}
          <div className="space-y-3 pt-2 border-t border-slate-800">
            <h4 className="text-xs font-black text-slate-300 flex items-center gap-2">
              <History className="w-4 h-4 text-cyan-400" />
              <span>سجل الإجراءات الكامل (History Timeline)</span>
            </h4>

            <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
              {issue.history.map((h, i) => (
                <div key={h.id || i} className="p-3 rounded-2xl bg-slate-950/80 border border-slate-800/80 text-xs space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-bold text-indigo-300 flex items-center gap-1.5">
                      <User className="w-3 h-3 text-slate-400" />
                      {h.actor}
                    </span>
                    <span className="text-slate-500 font-mono text-[10px]">{h.timestamp}</span>
                  </div>
                  <p className="text-slate-200 font-medium">{h.action}</p>
                  {h.notes && (
                    <p className="text-slate-400 text-[11px] bg-slate-900/60 p-2 rounded-xl mt-1 border border-slate-800/50">
                      💡 {h.notes}
                    </p>
                  )}
                  <div className="flex items-center gap-2 pt-1">
                    <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-800 text-slate-300">
                      {h.status}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-slate-800 flex items-center justify-between bg-slate-950/60">
          <div>
            {onDeleteIssue && (
              <button
                type="button"
                onClick={() => setShowDeleteConfirm(true)}
                className="px-4 py-2 bg-rose-600/20 hover:bg-rose-600 text-rose-300 hover:text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer border border-rose-500/30"
              >
                <Trash2 className="w-4 h-4" />
                <span>حذف هذه المشكلة</span>
              </button>
            )}
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={onClose}
              className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-bold transition cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="submit"
              form="issue-detail-form"
              className="px-5 py-2 bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-500 hover:to-blue-500 text-white rounded-xl text-xs font-bold transition shadow-lg shadow-indigo-600/30 flex items-center gap-2 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>حفظ التحديثات</span>
            </button>
          </div>
        </div>
      </div>

      <ConfirmActionModal
        isOpen={showDeleteConfirm}
        title={`حذف المشكلة ${issue.id}`}
        message={`هل أنت متأكد من حذف المشكلة ${issue.id} (${issue.serviceName}) نهائياً؟`}
        confirmLabel="حذف المشكلة"
        onConfirm={() => {
          if (onDeleteIssue) {
            onDeleteIssue(issue.id);
            onClose();
          }
        }}
        onCancel={() => setShowDeleteConfirm(false)}
      />
    </div>
  );
};
