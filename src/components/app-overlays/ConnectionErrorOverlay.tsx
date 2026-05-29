import React, { useEffect } from 'react';
import { motion } from 'framer-motion';
import { CheckCircle2, WifiOff, AlertTriangle, X, PhoneOff } from 'lucide-react';
import { TEXTS } from '../../constants';

interface Props {
    error: string;
    onDismiss: () => void;
}

export const ConnectionErrorOverlay = React.forwardRef<HTMLDivElement, Props>(({ error, onDismiss }, ref) => {
    useEffect(() => {
        if (error === TEXTS.SESSION.SESSION_ENDED) {
            const timer = setTimeout(onDismiss, 3000);
            return () => clearTimeout(timer);
        }
    }, [error, onDismiss]);

    return (
      <motion.div 
        ref={ref}
        initial={{ y: -100, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: -100, opacity: 0 }}
        className={`absolute top-20 left-4 right-4 z-[9000] p-4 rounded-2xl shadow-lg flex items-center gap-3 ${
          error === TEXTS.SESSION.SESSION_ENDED
              ? "bg-emerald-600 text-white" 
              : error === TEXTS.SESSION.CONN_LOST
                  ? "bg-amber-600 text-white"
                  : "bg-rose-500 text-white"
      }`}>
          {error === TEXTS.SESSION.SESSION_ENDED ? <CheckCircle2 className="shrink-0" /> : 
           error === TEXTS.SESSION.CONN_LOST ? <WifiOff className="shrink-0" /> :
           <AlertTriangle className="shrink-0" />}
          <p className="text-sm font-bold">{error}</p>
          <button onClick={onDismiss} className="mr-auto p-1 hover:bg-white/20 rounded-full">
              {error === TEXTS.SESSION.SESSION_ENDED ? <X size={16}/> : <PhoneOff size={16}/>}
          </button>
      </motion.div>
    );
});
