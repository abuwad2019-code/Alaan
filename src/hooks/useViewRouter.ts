import { useEffect, useRef } from 'react';
import { AppView } from '../types';

export const useViewRouter = (
  session: any,
  isOfflineMode: boolean,
  isCleaningUp: boolean,
  setCurrentView: (view: AppView) => void,
  mediaStopAll: () => void
) => {
  const currentViewRef = useRef<AppView>(AppView.HOME);

  // Sync currentViewRef with actual view updates (external to this hook)
  const syncView = (view: AppView) => {
    currentViewRef.current = view;
  };

  // Online Flow Router
  useEffect(() => {
    if (isOfflineMode || isCleaningUp) return;

    console.log("ROUTER: Online State changed to:", session.appState);

    switch (session.appState) {
      case 'idle':
      case 'error':
        if (
          currentViewRef.current === AppView.SESSION_ACTIVE ||
          currentViewRef.current === AppView.HOST_WAITING ||
          currentViewRef.current === AppView.HOST_INCOMING ||
          currentViewRef.current === AppView.JOIN_ENTER_CODE
        ) {
          const wasActive =
            (currentViewRef.current === AppView.HOST_WAITING && session.sessionPassword) ||
            (currentViewRef.current === AppView.JOIN_ENTER_CODE && session.appState !== 'idle') ||
            currentViewRef.current === AppView.SESSION_ACTIVE ||
            currentViewRef.current === AppView.HOST_INCOMING;

          if (wasActive || session.appState === 'error') {
            if (currentViewRef.current === AppView.JOIN_ENTER_CODE && session.appState !== 'error') return;
            mediaStopAll();
            setCurrentView(AppView.HOME);
          }
        }
        break;
      case 'waiting_for_guest':
        if (
          currentViewRef.current === AppView.HOME ||
          currentViewRef.current === AppView.ONBOARDING ||
          currentViewRef.current === AppView.HOST_INCOMING
        ) {
          setCurrentView(AppView.HOST_WAITING);
        }
        break;
      case 'incoming_call':
        setCurrentView(AppView.HOST_INCOMING);
        break;
      case 'waiting_for_host':
        if (currentViewRef.current === AppView.HOME || currentViewRef.current === AppView.JOIN_ENTER_CODE) {
          setCurrentView(AppView.JOIN_ENTER_CODE);
        }
        break;
      case 'connecting_p2p':
      case 'active':
        setCurrentView(AppView.SESSION_ACTIVE);
        break;
    }
  }, [session.appState, isOfflineMode, isCleaningUp, mediaStopAll, setCurrentView]);

  return { syncView };
};

export const useOfflineViewRouter = (
    offlineSession: any,
    isOfflineMode: boolean,
    isCleaningUp: boolean,
    setCurrentView: (view: AppView) => void,
    currentView: AppView
) => {
    useEffect(() => {
        if (!isOfflineMode || isCleaningUp) return;

        const isDirectAudio = offlineSession.sessionIntent?.startsWith('direct_audio');
        const isCallee = offlineSession.sessionIntent === 'direct_audio_callee';

        if (offlineSession.isConnected) {
            if (currentView !== AppView.SESSION_ACTIVE) {
                // If it's a direct audio call, we only show the view when actually in a call (incoming or active)
                if (!isDirectAudio) {
                    setCurrentView(AppView.SESSION_ACTIVE);
                } else if (offlineSession.callState === 'incoming' || offlineSession.callState === 'active') {
                    setCurrentView(AppView.SESSION_ACTIVE);
                }
            }
        } else if (offlineSession.callState === 'calling' || offlineSession.callState === 'connecting') {
            // For regular chats, we can stay on discovery view with the overlay 
            // OR transition to active if we want the "linking" UI to be part of the session view.
            // Currently, AppOverlays handles the "OfflineConnectionOverlay" when currentView !== SESSION_ACTIVE.
            if (isDirectAudio && !isCallee && currentView !== AppView.SESSION_ACTIVE) {
                setCurrentView(AppView.SESSION_ACTIVE);
            }
        } else if (!offlineSession.incomingRequest) {
            const isValidOfflineView = currentView === AppView.OFFLINE_MODE;
            if (currentView !== AppView.HOME && currentView !== AppView.ONBOARDING && currentView !== AppView.ADMIN && !isValidOfflineView) {
                // If we are in SESSION_ACTIVE, don't jump back to search unless explicitly disconnected
                if (currentView === AppView.SESSION_ACTIVE && (offlineSession.isConnected || offlineSession.callState === 'active')) {
                   return;
                }
                setCurrentView(AppView.OFFLINE_MODE);
            }
        }
    }, [isOfflineMode, offlineSession.isConnected, offlineSession.callState, offlineSession.incomingRequest, offlineSession.sessionIntent, currentView, setCurrentView, isCleaningUp]);
};
