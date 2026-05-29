import React from 'react';
import { Trash2 } from 'lucide-react';

interface DeleteMessageConfirmationProps {
  isOpen: boolean;
  count: number;
  onConfirm: () => void;
  onCancel: () => void;
}

export const DeleteMessageConfirmation: React.FC<DeleteMessageConfirmationProps> = ({ isOpen, count, onConfirm, onCancel }) => {
  if (!isOpen) return null;

  const title = count > 1 ? `حذف ${count} رسائل؟` : 'حذف الرسالة؟';
  const description = count > 1 
    ? `سيتم حذف الرسائل المحددة من عندك ومن عند الطرف الآخر أيضاً.` 
    : 'سيتم حذف الرسالة من عندك ومن عند الطرف الآخر أيضاً.';

  return (
    <div className="absolute inset-0 z-[100] flex items-center justify-center bg-black/90 animate-fade-in p-6">
      <div className="bg-brand-surface border border-slate-800 rounded-[2.5rem] p-8 w-full max-w-sm text-center shadow-2xl">
        <div className="w-16 h-16 bg-rose-500/10 rounded-full flex items-center justify-center mx-auto mb-6 flex-shrink-0">
          <Trash2 className="w-8 h-8 text-rose-500" />
        </div>
        <h3 className="text-xl font-black text-white mb-2">{title}</h3>
        <p className="text-brand-muted mb-8 text-sm font-bold leading-relaxed">
          {description}
        </p>
        <div className="flex gap-3">
          <button 
            onClick={onCancel} 
            className="flex-1 py-4 rounded-2xl bg-slate-800 text-white font-black"
          >
            إلغاء
          </button>
          <button 
            onClick={onConfirm} 
            className="flex-1 py-4 rounded-2xl bg-rose-500 text-white font-black shadow-lg shadow-rose-900/40"
          >
            حذف
          </button>
        </div>
      </div>
    </div>
  );
};
