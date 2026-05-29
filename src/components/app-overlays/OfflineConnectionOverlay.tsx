import React from 'react';
import { motion } from 'framer-motion';
import { PhoneCall, Link as LinkIcon } from 'lucide-react';
import { CallingDots } from '../session/CallingDots';

interface Props {
    callState: string;
    onCancel: () => void;
}

export const OfflineConnectionOverlay = React.forwardRef<HTMLDivElement, Props>(({ callState, onCancel }, ref) => (
    <motion.div 
      ref={ref}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="absolute inset-0 z-[10001] bg-slate-900 flex flex-col items-center justify-between py-16 px-6 text-white text-center"
    >
      <div className="flex flex-col items-center space-y-6 pt-10">
        <div className="w-32 h-32 rounded-full bg-slate-800 flex items-center justify-center relative">
          <motion.div 
            animate={{ scale: [1, 1.5, 1], opacity: [0.2, 0.1, 0.2] }}
            transition={{ duration: 2, repeat: Infinity }}
            className="absolute inset-0 bg-amber-500 rounded-full" 
          />
          <motion.div 
            animate={{ scale: [1, 1.2, 1], opacity: [0.1, 0.05, 0.1] }}
            transition={{ duration: 3, repeat: Infinity }}
            className="absolute -inset-8 bg-amber-500 rounded-full" 
          />
          {callState === 'requesting' || callState === 'calling' ? (
            <PhoneCall size={64} className="text-amber-500 relative z-10 animate-bounce" />
          ) : (
            <LinkIcon size={64} className="text-amber-500 relative z-10 animate-spin" />
          )}
        </div>
        
        <div className="space-y-2">
          <h2 className="text-3xl font-black text-white tracking-tight">
            {callState === 'requesting' || callState === 'calling' ? 'جاري طلب الجلسة...' : 'جاري ربط الجلسة...'}
          </h2>
          <p className="text-slate-400 font-medium text-lg">
            {callState === 'requesting' || callState === 'calling' ? 'يرجى الانتظار حتى يقبل الطرف الآخر' : 'يتم الآن تأسيس اتصال آمن'}
          </p>
        </div>
      </div>

      <div className="w-full flex flex-col items-center gap-12 mb-10">
        <CallingDots />
        
        <motion.button 
          whileTap={{ scale: 0.9 }}
          onClick={onCancel}
          className="px-12 py-4 bg-white/10 text-white border border-white/20 rounded-[2rem] font-black hover:bg-rose-500 hover:border-rose-500 transition-all shadow-lg"
        >
          إلغاء الطلب
        </motion.button>
      </div>
    </motion.div>
));
