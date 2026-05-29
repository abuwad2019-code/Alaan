import React, { useRef, useEffect } from 'react';
import { Phone } from 'lucide-react';
import { BaseSessionContext } from '../../types';
import { RemotePeerStatus } from './RemotePeerStatus';

interface VideoLayerProps {
  activeSession: BaseSessionContext;
  remoteVideoRef: React.RefObject<HTMLVideoElement>;
  isRemoteVideoActive: boolean;
  remotePeer: any;
  isVideoMaximized: boolean;
  isOfflineMode: boolean;
  media: any;
  isSwapped?: boolean;
  localStream?: MediaStream | null;
  isBackCamera?: boolean;
}

export const VideoLayer: React.FC<VideoLayerProps> = React.memo(({
  activeSession,
  remoteVideoRef,
  isRemoteVideoActive,
  remotePeer,
  isVideoMaximized,
  isOfflineMode,
  media,
  isSwapped = false,
  localStream = null,
  isBackCamera = false
}) => {
  const localVideoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const video = localVideoRef.current;
    if (video && localStream && isSwapped) {
      if (video.srcObject !== localStream) {
        video.srcObject = localStream;
        video.muted = true;
        video.play().catch(e => console.log("Local bg play err", e));
      }
    } else if (video) {
      video.srcObject = null;
    }
  }, [localStream, isSwapped]);

  const shouldShowVideoLayer = (!isOfflineMode || activeSession.callState !== 'idle') && 
    (media.isCamOn || isRemoteVideoActive || media.isMicOn || (remotePeer?.isMicOn) || activeSession.isAudioCall || activeSession.isVideoCall);

  if (!shouldShowVideoLayer) return null;

  return (
    <div className={`absolute inset-0 w-full h-full bg-black flex items-center justify-center overflow-hidden animate-fade-in transition-all duration-500 ${isVideoMaximized ? 'z-[100]' : 'z-0'}`}>
        <div className="relative w-full h-full flex items-center justify-center">
            {/* Background 1: Remote Video Feed */}
            <video 
                ref={remoteVideoRef} 
                autoPlay 
                playsInline 
                className={`absolute inset-0 w-full h-full object-cover transition-all duration-500 ${isRemoteVideoActive && !isSwapped ? 'opacity-100 z-10' : 'opacity-0 z-0 pointer-events-none'}`} 
            />

            {/* Background 2: Local Video Feed (When swapped) */}
            <video 
                ref={localVideoRef} 
                autoPlay 
                muted 
                playsInline 
                className={`absolute inset-0 w-full h-full object-cover transition-all duration-500 ${isSwapped ? 'opacity-100 z-10' : 'opacity-0 z-0 pointer-events-none'} ${(!isBackCamera) ? 'transform scale-x-[-1]' : ''}`} 
            />

            {/* Status alerts overlay */}
            {!isRemoteVideoActive && !isSwapped && (
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-900 z-20 animate-fade-in">
                    {activeSession.isPeerRinging && (
                        <>
                            <div className="w-24 h-24 rounded-full bg-brand-accent/10 flex items-center justify-center text-brand-accent mb-4">
                                <Phone size={40} />
                            </div>
                            <p className="text-brand-muted font-bold">
                                جاري الرنين...
                            </p>
                        </>
                    )}
                </div>
            )}
            {!activeSession.isPeerRinging && (
                <div className="absolute inset-x-0 bottom-0 z-20 pointer-events-none">
                     <RemotePeerStatus remotePeer={remotePeer} isRemoteVideoActive={isRemoteVideoActive} />
                </div>
            )}
        </div>
    </div>
  );
});
