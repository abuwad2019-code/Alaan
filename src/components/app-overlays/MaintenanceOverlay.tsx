import React from 'react';
import { motion } from 'framer-motion';
import { ShieldAlert } from 'lucide-react';

interface Props {
    message: string;
}

export const MaintenanceOverlay = React.forwardRef<HTMLDivElement, Props>(({ message }, ref) => (
    <motion.div 
        ref={ref}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-[20000] bg-brand-bg flex items-center justify-center p-8 text-center"
    >
        <div className="space-y-6 max-w-sm">
            <div className="w-24 h-24 bg-amber-500/10 rounded-[2.5rem] flex items-center justify-center mx-auto text-amber-500">
                <ShieldAlert size={48} />
            </div>
            <div className="space-y-2">
                <h2 className="text-2xl font-black text-white">وضع الصيانة</h2>
                <p className="text-sm font-bold text-slate-400 leading-relaxed">
                    {message}
                </p>
            </div>
            <div className="pt-4">
                <div className="inline-flex items-center gap-2 px-4 py-2 bg-slate-800 rounded-full text-[10px] font-black text-slate-500 uppercase tracking-widest">
                    <div className="w-2 h-2 bg-amber-500 rounded-full animate-pulse" />
                    جاري العمل على التحديث
                </div>
            </div>
        </div>
    </motion.div>
));
