import React from 'react';
import { motion } from 'framer-motion';
import { User, Phone, PhoneOff } from 'lucide-react';
import { TEXTS } from '../../constants';
import { CallingDots } from '../session/CallingDots';

interface Props {
    onAccept: () => void;
    onReject: () => void;
}

export const IncomingPagerOverlay = React.forwardRef<HTMLDivElement, Props>(({ onAccept, onReject }, ref) => (
    <motion.div 
      ref={ref}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="absolute inset-0 z-[9999] bg-slate-900 flex flex-col items-center justify-between pt-safe pb-safe px-6 text-white text-center"
    >
      <div className="flex flex-col items-center space-y-6 pt-10">
        <div className="w-32 h-32 rounded-full bg-slate-800 flex items-center justify-center relative">
          <motion.div 
            animate={{ scale: [1, 1.5, 1], opacity: [0.2, 0.1, 0.2] }}
            transition={{ duration: 2, repeat: Infinity }}
            className="absolute inset-0 bg-emerald-500 rounded-full" 
          />
          <motion.div 
            animate={{ scale: [1, 1.2, 1], opacity: [0.1, 0.05, 0.1] }}
            transition={{ duration: 3, repeat: Infinity }}
            className="absolute -inset-8 bg-emerald-500 rounded-full" 
          />
          <User size={64} className="text-slate-400 relative z-10" />
        </div>
        <div>
          <h1 className="text-3xl font-black mb-2 tracking-tight">{TEXTS.ALARM.TITLE}</h1>
          <p className="text-slate-400 text-lg font-medium">{TEXTS.ALARM.DESC}</p>
        </div>
      </div>

      <div className="w-full flex flex-col items-center gap-12 mb-10">
        <CallingDots />
        
        <div className="w-full grid grid-cols-2 gap-8 px-4">
          <motion.button 
            whileTap={{ scale: 0.85 }}
            onClick={onAccept} 
            className="flex flex-col items-center justify-center gap-4 p-8 rounded-[2.5rem] bg-emerald-500 text-brand-dark hover:bg-emerald-400 transition-all shadow-[0_0_40px_rgba(16,185,129,0.3)]"
          >
            <motion.div 
              animate={{ scale: [1, 1.1, 1] }}
              transition={{ duration: 1, repeat: Infinity }}
              className="w-16 h-16 rounded-full bg-white/20 flex items-center justify-center"
            >
              <Phone size={32} fill="currentColor" />
            </motion.div>
            <span className="font-black text-lg">{TEXTS.ALARM.ACCEPT}</span>
          </motion.button>

          <motion.button 
            whileTap={{ scale: 0.85 }}
            onClick={onReject} 
            className="flex flex-col items-center justify-center gap-4 p-8 rounded-[2.5rem] bg-rose-500/10 text-rose-500 hover:bg-rose-500 hover:text-white transition-all border border-rose-500/20 shadow-lg shadow-rose-500/5"
          >
            <div className="w-16 h-16 rounded-full bg-rose-500/20 flex items-center justify-center">
              <PhoneOff size={32} />
            </div>
            <span className="font-black text-lg">{TEXTS.ALARM.REJECT}</span>
          </motion.button>
        </div>
      </div>
    </motion.div>
));
