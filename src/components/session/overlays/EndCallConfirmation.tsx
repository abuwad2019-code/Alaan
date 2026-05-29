import React from 'react';
import { PhoneOff } from 'lucide-react';

interface EndCallConfirmationProps {
  isOpen: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export const EndCallConfirmation: React.FC<EndCallConfirmationProps> = ({ isOpen, onConfirm, onCancel }) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[150] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/80" onClick={onCancel} />
      <div className="bg-brand-surface border border-white/10 rounded-3xl p-6 w-full max-w-sm relative z-10 shadow-2xl animate-fade-in">
        <div className="w-16 h-16 bg-rose-500/20 rounded-full flex items-center justify-center mb-4 mx-auto">
          <PhoneOff className="text-rose-500" size={32} />
        </div>
        <h3 className="text-xl font-black text-white text-center mb-2">إنهاء المكالمة؟</h3>
        <p className="text-brand-muted text-center mb-6 text-sm">
          هل أنت متأكد أنك تريد إنهاء المكالمة والعودة إلى الدردشة؟ سيتم إشعار الطرف الآخر بذلك.
        </p>
        <div className="flex gap-3">
          <button 
            onClick={onCancel}
            className="flex-1 py-3 bg-white/5 hover:bg-white/10 text-white font-bold rounded-xl transition-colors"
          >
            إلغاء
          </button>
          <button 
            onClick={onConfirm}
            className="flex-1 py-3 bg-rose-500 hover:bg-rose-600 text-white font-bold rounded-xl transition-colors"
          >
            إنهاء المكالمة
          </button>
        </div>
      </div>
    </div>
  );
};
