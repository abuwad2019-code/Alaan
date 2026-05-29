import { useEffect, useRef } from 'react';
import { MessageType, BaseSessionContext } from '../types';

export const useCallSignals = (
  activeSession: BaseSessionContext,
  media: any,
  isOfflineMode: boolean
) => {
  const lastMicStatus = useRef<boolean | undefined>(undefined);
  const lastCamStatus = useRef<boolean | undefined>(undefined);

  useEffect(() => {
    if (activeSession.appState === 'active') {
        if (isOfflineMode && activeSession.callState !== 'active') return;
        
        const micStatus = isOfflineMode ? activeSession.isMicOn : media.isMicOn;
        const camStatus = isOfflineMode ? activeSession.isCamOn : media.isCamOn;

        if (micStatus !== lastMicStatus.current) {
            activeSession.sendMessage(micStatus ? 'MIC_ON' : 'MIC_OFF', MessageType.SIGNAL);
            lastMicStatus.current = micStatus;
        }
        if (camStatus !== lastCamStatus.current) {
            activeSession.sendMessage(camStatus ? 'CAM_ON' : 'CAM_OFF', MessageType.SIGNAL);
            lastCamStatus.current = camStatus;
        }
    }
  }, [
    media.isMicOn, 
    media.isCamOn, 
    isOfflineMode, 
    activeSession.appState, 
    activeSession.callState, 
    activeSession.isMicOn, 
    activeSession.isCamOn,
    activeSession.sendMessage
  ]);
};
