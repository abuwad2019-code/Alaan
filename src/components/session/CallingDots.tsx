import React from 'react';
import { motion } from 'framer-motion';

export const CallingDots: React.FC = () => {
  return (
    <div className="flex items-center justify-center gap-3 h-8 w-full px-4 relative overflow-hidden">
      <div className="flex gap-3">
        {[...Array(8)].map((_, i) => (
          <motion.div
            key={i}
            className={`w-2 h-2 rounded-full ${i < 4 ? 'bg-emerald-500' : 'bg-rose-500'}`}
            animate={{
              scale: [0.8, 1.4, 0.8],
              opacity: [0.2, 1, 0.2],
              x: i < 4 ? [-30, 30] : [30, -30]
            }}
            transition={{
              duration: 2,
              repeat: Infinity,
              delay: (i % 4) * 0.4,
              ease: "easeInOut"
            }}
          />
        ))}
      </div>
    </div>
  );
};
