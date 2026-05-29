import React from 'react';
import { PhoneOff, Phone, Mic, MicOff, Volume2, VolumeX, User } from 'lucide-react';
import { BaseSessionContext } from '../../types';

interface DirectAudioCallViewProps {
  activeSession: BaseSessionContext;
  remotePeer: any;
  peerName: string;
  sessionDuration: string;
  handleToggleAudio: () => void | Promise<void>;
  onEndCall: () => void;
  onAcceptCall: () => void;
  onRejectCall: () => void;
  isMicOn: boolean;
  isSpeakerOn: boolean;
  onToggleSpeaker: () => void;
}

export const DirectAudioCallView: React.FC<DirectAudioCallViewProps> = ({
  activeSession,
  remotePeer,
  peerName,
  sessionDuration,
  handleToggleAudio,
  onEndCall,
  onAcceptCall,
  onRejectCall,
  isMicOn,
  isSpeakerOn,
  onToggleSpeaker
}) => {
  const isIncoming = activeSession.callState === 'incoming';
  const isActive = activeSession.callState === 'active';

  return (
    <div className="absolute inset-0 z-[100] flex flex-col bg-[#0F111A] items-center justify-between py-16 animate-fade-in overflow-hidden" style={{ paddingTop: 'calc(var(--status-bar-height, 0px) + 4rem)' }}>
        {/* Ambient background glow */}
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-full max-w-lg aspect-square bg-emerald-500/5 rounded-full opacity-10 pointer-events-none" />
        
        <div className="flex flex-col items-center mt-10 relative z-10">
            {/* Large Avatar Container */}
            <div className={`w-48 h-48 rounded-full flex items-center justify-center mb-10 shadow-2xl relative transition-all duration-700 ${isActive ? 'scale-105' : 'scale-100'}`}>
                {isActive && (
                  <div className="absolute -inset-4 rounded-full border border-emerald-500/10 animate-pulse" />
                )}
                <div className="w-full h-full bg-[#1A1D29] rounded-full flex items-center justify-center ring-1 ring-white/10 overflow-hidden">
                    <User size={96} className="text-[#3A3F52]" strokeWidth={1.5} />
                </div>
            </div>
            
            <h2 className="text-4xl lg:text-5xl font-black text-white px-6 text-center tracking-tight mb-4">{peerName}</h2>
            
            <div className="flex items-center gap-3">
              {isActive && <div className="w-2.5 h-2.5 rounded-full bg-[#00DDA2] shadow-[0_0_10px_rgba(0,221,162,0.5)] order-1" />}
              <p className="text-[#8E94A8] font-bold text-2xl tracking-widest order-2">
                  {isActive ? sessionDuration : 
                   activeSession.isPeerRinging ? 'جاري الرنين...' :
                   (activeSession.callState === 'calling' || activeSession.callState === 'connecting' || activeSession.callState === 'requesting') ? 'جاري الاتصال...' :
                   isIncoming ? 'مكالمة واردة...' : 'جاري الربط...'}
              </p>
            </div>
        </div>

        <div className="flex flex-col items-center gap-14 mb-12 w-full max-w-sm px-8 relative z-10 transition-all duration-500 delay-200">
            {isActive && (
                <div className="flex items-center justify-center gap-12 w-full mb-4">
                    {/* Mute Button */}
                    <button 
                        onClick={() => handleToggleAudio()}
                        className={`w-20 h-20 rounded-full flex flex-col items-center justify-center transition-all bg-[#1A1D29] border border-white/5 active:scale-90 ${!isMicOn ? 'text-rose-500' : 'text-white'}`}
                    >
                        {isMicOn ? <Mic size={32} strokeWidth={2} /> : <MicOff size={32} strokeWidth={2} />}
                    </button>

                    {/* Speaker Button */}
                    <button 
                        onClick={onToggleSpeaker}
                        className={`w-20 h-20 rounded-full flex flex-col items-center justify-center transition-all shadow-xl active:scale-90 ${isSpeakerOn ? 'bg-white text-slate-900' : 'bg-[#1A1D29] text-white border border-white/5'}`}
                    >
                        {isSpeakerOn ? <Volume2 size={32} strokeWidth={2} /> : <VolumeX size={32} strokeWidth={2} />}
                    </button>
                </div>
            )}
            
            {isIncoming ? (
                <div className="flex gap-14">
                  <div className="flex flex-col items-center gap-4">
                    <button 
                      onClick={onAcceptCall} 
                      className="w-24 h-24 bg-[#00DDA2] rounded-full flex items-center justify-center shadow-2xl shadow-emerald-500/20 active:scale-90 transition-all hover:brightness-110"
                    >
                      <Phone size={36} className="text-white fill-current" />
                    </button>
                    <span className="text-[#00DDA2] font-black text-base">قبول</span>
                  </div>

                  <div className="flex flex-col items-center gap-4">
                    <button 
                      onClick={onRejectCall} 
                      className="w-24 h-24 bg-[#FF4B6B] rounded-full flex items-center justify-center shadow-2xl shadow-rose-500/20 active:scale-90 transition-all hover:brightness-110"
                    >
                      <PhoneOff size={36} className="text-white" />
                    </button>
                    <span className="text-[#FF4B6B] font-black text-base">رفض</span>
                  </div>
                </div>
            ) : (
                <div className="flex flex-col items-center gap-4">
                  <button 
                      onClick={onEndCall}
                      className="w-24 h-24 bg-[#FF4B6B] rounded-full flex items-center justify-center shadow-2xl shadow-rose-500/30 hover:brightness-110 transition-all active:scale-90"
                  >
                      <PhoneOff size={40} className="text-white" />
                  </button>
                  <span className="text-[#FF4B6B] font-black text-lg mt-2">{isActive ? 'إنهاء' : 'إلغاء'}</span>
                </div>
            )}
        </div>
    </div>
  );
};
