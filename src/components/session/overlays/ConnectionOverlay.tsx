import React from 'react';
import { Loader2 } from 'lucide-react';

interface ConnectionOverlayProps {
  showSkipButton: boolean;
  onSkip: () => void;
}

export const ConnectionOverlay: React.FC<ConnectionOverlayProps> = ({ showSkipButton, onSkip }) => {
  return (
    <div className="w-full h-full flex flex-col items-center justify-center bg-slate-950/50 p-6 text-center">
      <Loader2 size={48} className="text-emerald-500 animate-spin mb-4" />
      <div className="text-white/80 text-sm font-bold animate-pulse mb-8">
        جاري إنشاء الجلسة المشفرة...
      </div>
      {showSkipButton && (
        <button 
          onClick={onSkip}
          className="px-6 py-3 bg-white/10 hover:bg-white/20 border border-white/10 rounded-2xl text-white text-xs font-black transition-all animate-fade-in"
        >
          تخطي للدردشة (وضع النص فقط)
        </button>
      )}
    </div>
  );
};
