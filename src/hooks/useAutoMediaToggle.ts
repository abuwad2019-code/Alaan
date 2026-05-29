import { useEffect, useRef } from 'react';
import { CallState, BaseSessionContext } from '../types';

export const useAutoMediaToggle = (
  activeSession: BaseSessionContext,
  media: any,
  isOfflineMode: boolean
) => {
  const prevCallStateRef = useRef<CallState>('idle');

  useEffect(() => {
    if (isOfflineMode) return;
    
    const prevCallState = prevCallStateRef.current;
    const currentCallState = activeSession.callState || 'idle';
    
    // Only auto-enable media when transitioning TO active state
    if (currentCallState === 'active' && prevCallState !== 'active') {
      console.log("SESSION_VIEW: Call became active, auto-enabling media for type:", activeSession.callType);
      if (activeSession.callType === 'video') {
        media.toggleVideo(true);
        media.toggleAudio(true);
      } else if (activeSession.callType === 'audio') {
        media.toggleAudio(true);
        media.toggleVideo(false);
      }
    } 
    // Auto-disable and STOP media when call ends (transitioning to idle)
    else if (currentCallState === 'idle' && prevCallState !== 'idle') {
      console.log("SESSION_VIEW: Call ended, stopping all media tracks to save battery");
      media.stopAll();
    }
    
    prevCallStateRef.current = currentCallState;
  }, [
    activeSession.callState, 
    activeSession.callType, 
    isOfflineMode, 
    media.toggleAudio, 
    media.toggleVideo, 
    media.isMicOn, 
    media.isCamOn
  ]);
};
