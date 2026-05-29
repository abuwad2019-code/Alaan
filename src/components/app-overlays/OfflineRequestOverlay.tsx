import React from 'react';
import { motion } from 'framer-motion';
import { User, PhoneOff, Phone } from 'lucide-react';

interface Props {
    callerName: string;
    onAccept: () => void;
    onReject: () => void;
    isDirectAudio?: boolean;
}

export const OfflineRequestOverlay = React.forwardRef<HTMLDivElement, Props>(({ callerName, onAccept, onReject, isDirectAudio }, ref) => {
    if (isDirectAudio) return null;
    
    return (
        <motion.div 
      ref={ref}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="absolute inset-0 z-[9999] bg-slate-900 flex flex-col items-center justify-between py-16 px-6 text-white text-center"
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
          <motion.div 
            animate={{ 
              boxShadow: ["0 0 0px rgba(245,158,11,0)", "0 0 30px rgba(245,158,11,0.4)", "0 0 0px rgba(245,158,11,0)"]
            }}
            transition={{ duration: 2, repeat: Infinity }}
            className="w-full h-full rounded-full overflow-hidden relative z-10 border-4 border-amber-500/30"
          >
            <div className="w-full h-full bg-slate-800 flex items-center justify-center">
              <User size={64} className="text-amber-500" />
            </div>
          </motion.div>
        </div>
        <div>
          <h2 className="text-3xl font-black mb-2 tracking-tight">
            {isDirectAudio ? 'مكالمة صوتية واردة' : 'طلب جلسة محلي'}
          </h2>
          <p className="text-slate-400 text-lg font-medium">
            <span className="text-amber-500">{callerName}</span> {isDirectAudio ? 'يتصل بك الآن' : 'يريد بدء جلسة معك'}
          </p>
        </div>
      </div>

      <div className="w-full flex flex-col items-center gap-12 mb-10">
        <div className="w-full px-4">
          <div className="relative flex items-center justify-center h-24">
            {/* Reject Button (Left) */}
            <motion.button 
              whileTap={{ scale: 0.85 }}
              onClick={onReject}
              className="absolute left-0 z-20 flex flex-col items-center justify-center gap-2 w-24 h-24 rounded-full bg-rose-500 text-white hover:bg-rose-400 transition-all shadow-[0_0_40px_rgba(244,63,94,0.3)]"
            >
              <PhoneOff size={32} />
            </motion.button>

            {/* Animated Dots in between */}
            <div className="flex-1 flex items-center justify-center gap-2 px-24">
              {[...Array(6)].map((_, i) => (
                <motion.div
                  key={i}
                  className="w-2 h-2 rounded-full bg-amber-500/50"
                  animate={{
                    scale: [1, 1.5, 1],
                    opacity: [0.3, 1, 0.3],
                  }}
                  transition={{
                    duration: 1.5,
                    repeat: Infinity,
                    delay: i * 0.2,
                  }}
                />
              ))}
            </div>

            {/* Accept Button (Right) */}
            <motion.button 
              whileTap={{ scale: 0.85 }}
              onClick={onAccept}
              className="absolute right-0 z-20 flex flex-col items-center justify-center gap-2 w-24 h-24 rounded-full bg-emerald-500 text-brand-dark hover:bg-emerald-400 transition-all shadow-[0_0_40px_rgba(16,185,129,0.3)]"
            >
              <motion.div 
                animate={{ scale: [1, 1.1, 1] }}
                transition={{ duration: 1, repeat: Infinity }}
              >
                <Phone size={32} fill="currentColor" />
              </motion.div>
            </motion.button>
          </div>
          
          <div className="flex justify-between px-4 mt-4">
            <span className="text-emerald-500 font-black text-sm">قبول</span>
            <span className="text-rose-500 font-black text-sm">رفض</span>
          </div>
        </div>
      </div>
    </motion.div>
    );
});
