import React from 'react';
import { Mic, Video, Phone, PhoneOff } from 'lucide-react';
import { CallState, CallType } from '../../../types';

interface OfflineCallOverlayProps {
  callState: CallState;
  callType: CallType;
  isPeerRinging?: boolean;
  onAccept: () => void;
  onReject: () => void;
  onEnd: () => void;
  isDirectAudio?: boolean;
  callerName?: string;
}

import { motion } from 'framer-motion';

export const OfflineCallOverlay = React.forwardRef<HTMLDivElement, OfflineCallOverlayProps>(({ 
  callState, 
  callType, 
  isPeerRinging,
  onAccept, 
  onReject, 
  onEnd,
  isDirectAudio,
  callerName
}, ref) => {
  if (callState === 'idle' || callState === 'active') return null;

  if (callState === 'calling' || callState === 'connecting' || callState === 'requesting') {
    const isSession = callType === null;
    let statusText = isPeerRinging ? 'جاري الرنين...' : 'جاري الطلب...';
    let subText = 'يرجى الانتظار حتى يرد الطرف الآخر';

    if (isDirectAudio) {
      statusText = isPeerRinging ? 'جاري الاتصال...' : 'جاري الطلب...';
    } else if (isSession) {
      statusText = isPeerRinging ? 'رنين الجلسة...' : 'طلب جلسة...';
    }

    return (
      <motion.div 
        ref={ref}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="absolute inset-0 z-[120] flex flex-col items-center justify-center bg-slate-900/95 backdrop-blur-sm pointer-events-auto"
      >
        <div className="w-24 h-24 bg-emerald-500/20 rounded-full flex items-center justify-center mb-6 animate-pulse">
            {callType === 'video' ? <Video size={40} className="text-emerald-500" /> : <Mic size={40} className="text-emerald-500" />}
        </div>
        
        <div className="text-center px-8 mb-12">
          <h2 className="text-2xl font-black text-white mb-2">{statusText}</h2>
          <p className="text-slate-400 font-medium">{subText}</p>
        </div>

        <button 
          onClick={onEnd} 
          className="w-16 h-16 bg-rose-500 rounded-full flex items-center justify-center shadow-lg shadow-rose-500/30 active:scale-95 transition-transform"
        >
          <PhoneOff size={28} className="text-white" />
        </button>
      </motion.div>
    );
  }

  if (callState === 'incoming') {
    const isSession = callType === null;
    let titleText = (isSession && !isDirectAudio) ? 'طلب جلسة وارد' : (callType === 'video' ? 'مكالمة فيديو' : 'مكالمة صوتية');
    let subTitle = callerName || 'مستخدم متصل';
    let descText = (isSession && !isDirectAudio)
      ? 'طرف آخر يطلب التحدث معك الآن' 
      : 'الطرف الآخر يطلب التحدث معك الآن';

    return (
      <motion.div 
        ref={ref}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-[120] flex items-center justify-center p-4 pointer-events-auto"
      >
        <div className="absolute inset-0 bg-slate-950/95 backdrop-blur-sm" />
        <motion.div 
          initial={{ scale: 0.9, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          exit={{ scale: 0.9, opacity: 0 }}
          className="relative w-full max-w-sm flex flex-col items-center"
        >
            <div className="w-32 h-32 rounded-full bg-emerald-500/10 flex items-center justify-center mb-8 animate-pulse">
                <div className="w-24 h-24 rounded-full bg-emerald-500 flex items-center justify-center text-slate-900 shadow-2xl shadow-emerald-500/40">
                    {callType === 'video' ? <Video size={48} /> : <Phone size={48} />}
                </div>
            </div>
            
            <h3 className="text-3xl font-black text-white mb-3 text-center">
                {titleText}
            </h3>
            <p className="text-slate-400 text-center mb-16 font-medium">
                {subTitle}
            </p>

            <div className="flex gap-12 w-full justify-center">
                <button 
                    onClick={onReject} 
                    className="w-20 h-20 rounded-full bg-rose-500 flex items-center justify-center text-white shadow-xl shadow-rose-500/20 hover:bg-rose-600 transition-all active:scale-90"
                >
                    <PhoneOff size={32} />
                </button>
                <button 
                    onClick={onAccept} 
                    className="w-20 h-20 rounded-full bg-emerald-500 flex items-center justify-center text-slate-900 shadow-xl shadow-emerald-500/20 hover:bg-emerald-600 transition-all active:scale-90"
                >
                    <Phone size={32} />
                </button>
            </div>
        </motion.div>
      </motion.div>
    );
  }

  return null;
});
