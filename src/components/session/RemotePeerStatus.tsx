import React from 'react';
import { Mic, MicOff } from 'lucide-react';
import { RemotePeerData } from '../../types';

interface RemotePeerStatusProps {
  remotePeer: RemotePeerData | null;
  isRemoteVideoActive: boolean;
}

export const RemotePeerStatus: React.FC<RemotePeerStatusProps> = ({ remotePeer, isRemoteVideoActive }) => {
  const isMicOn = remotePeer?.isMicOn;

  if (isRemoteVideoActive) {
      return (
          <div className="absolute top-24 left-4 z-[110] flex items-center gap-2 bg-black/60 px-3 py-2 rounded-2xl border border-white/10 animate-fade-in">
              <div className={`w-2 h-2 rounded-full ${isMicOn ? 'bg-emerald-500 animate-pulse' : 'bg-slate-500'}`} />
              <span className="text-[10px] font-bold text-white/90">
                  {isMicOn ? 'يتحدث...' : 'صامت'}
              </span>
              {isMicOn && (
                  <div className="absolute -inset-1 rounded-2xl border border-emerald-500/30 animate-ping pointer-events-none" />
              )}
          </div>
      );
  }

  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center text-white/30 space-y-4">
      <div className="relative">
          {isMicOn && (
              <>
                  <div className="absolute -inset-4 rounded-full border-2 border-emerald-500/20 animate-ping" />
                  <div className="absolute -inset-8 rounded-full border border-emerald-500/10 animate-ping [animation-delay:0.5s]" />
              </>
          )}
          <div className={`w-32 h-32 rounded-full flex items-center justify-center border-4 transition-all duration-500 ${isMicOn ? 'border-emerald-500/50 bg-emerald-500/10 shadow-2xl shadow-emerald-500/20' : 'border-slate-700 bg-slate-800'}`}>
            {isMicOn ? <Mic size={48} className="text-emerald-500 animate-pulse" /> : <MicOff size={48} className="text-slate-500" />}
          </div>
      </div>
      <div className="flex flex-col items-center">
        <span className="text-lg font-bold text-white">{isMicOn ? 'يتحدث الآن...' : 'صامت'}</span>
      </div>
    </div>
  );
};
