import React from 'react';
import { motion } from 'framer-motion';
import { Loader2 } from 'lucide-react';

export const ConnectingP2POverlay = React.forwardRef<HTMLDivElement, {}>((_, ref) => (
      <motion.div 
        ref={ref}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="absolute inset-0 z-[9999] bg-slate-900/95 flex flex-col items-center justify-center text-white"
      >
          <Loader2 size={64} className="animate-spin text-emerald-500 mb-6" />
          <h2 className="text-2xl font-bold mb-2">جاري تأمين الجلسة...</h2>
          <p className="text-slate-400">يتم الآن فتح جلسة مشفرة بين الطرفين</p>
      </motion.div>
));
