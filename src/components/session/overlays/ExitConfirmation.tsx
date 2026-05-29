import React from 'react';
import { AlertTriangle } from 'lucide-react';

import { motion } from 'framer-motion';

interface ExitConfirmationProps {
  isOpen: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ExitConfirmation = React.forwardRef<HTMLDivElement, ExitConfirmationProps>(({ isOpen, onConfirm, onCancel }, ref) => {
  if (!isOpen) return null;

  return (
    <motion.div 
      ref={ref}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="absolute inset-0 z-[100] flex items-center justify-center bg-black/90 p-6"
    >
      <motion.div 
        initial={{ scale: 0.9, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.9, opacity: 0 }}
        className="bg-brand-surface border border-slate-800 rounded-[2.5rem] p-8 w-full max-w-sm text-center shadow-2xl"
      >
        <div className="w-16 h-16 bg-rose-500/10 rounded-full flex items-center justify-center mx-auto mb-6">
          <AlertTriangle className="w-8 h-8 text-rose-500" />
        </div>
        <h3 className="text-xl font-black text-white mb-2">إنهاء الجلسة؟</h3>
        <p className="text-brand-muted mb-8 text-sm font-bold leading-relaxed">
          بمجرد الإنهاء، ستُحذف كافة الرسائل والبيانات فوراً.
        </p>
        <div className="flex gap-3">
          <button 
            onClick={onCancel} 
            className="flex-1 py-4 rounded-2xl bg-slate-800 text-white font-black"
          >
            تراجع
          </button>
          <button 
            onClick={onConfirm} 
            className="flex-1 py-4 rounded-2xl bg-rose-500 text-white font-black shadow-lg shadow-rose-900/40"
          >
            تأكيد
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
});
