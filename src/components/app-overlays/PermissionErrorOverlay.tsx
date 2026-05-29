import React from 'react';
import { motion } from 'framer-motion';
import { ShieldAlert } from 'lucide-react';

interface Props {
    error: string;
    onDismiss: () => void;
}

export const PermissionErrorOverlay = React.forwardRef<HTMLDivElement, Props>(({ error, onDismiss }, ref) => (
    <motion.div 
      ref={ref}
      initial={{ opacity: 0, scale: 0.9 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.9 }}
      className="fixed inset-0 z-[10000] bg-brand-dark/95 flex flex-col items-center justify-center p-8 text-center"
    >
      <ShieldAlert size={64} className="text-rose-500 mb-6" />
      <h2 className="text-2xl font-black text-white mb-4">تنبيه الصلاحيات</h2>
      <p className="text-slate-300 mb-8 max-w-md leading-relaxed">{error}</p>
      <button onClick={onDismiss} className="py-4 px-12 bg-emerald-500 hover:bg-emerald-400 text-brand-dark font-black rounded-2xl transition-colors">حسناً، فهمت</button>
    </motion.div>
));
