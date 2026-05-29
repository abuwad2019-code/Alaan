import React from 'react';
import { AnimatePresence } from 'framer-motion';
import { AppView } from '../../types';
import { useSessionContext } from '../../contexts/SessionContext';
import { useMediaContext } from '../../contexts/MediaContext';
import { usePagerContext } from '../../contexts/PagerContext';
import { useOfflineSessionContext } from '../../contexts/OfflineSessionContext';

// Overlays
import { MaintenanceOverlay } from './MaintenanceOverlay';
import { ConnectingP2POverlay } from './ConnectingP2POverlay';
import { PermissionErrorOverlay } from './PermissionErrorOverlay';
import { ConnectionErrorOverlay } from './ConnectionErrorOverlay';
import { IncomingPagerOverlay } from './IncomingPagerOverlay';
import { OfflineRequestOverlay } from './OfflineRequestOverlay';
import { OfflineConnectionOverlay } from './OfflineConnectionOverlay';
import { OfflineOnboarding } from '../OfflineOnboarding';
import { ExitConfirmation } from '../session/overlays/ExitConfirmation';
import { OfflineCallOverlay } from '../session/overlays/OfflineCallOverlay';

interface AppOverlaysProps {
  currentView: AppView;
  isOfflineMode: boolean;
  remoteConfig: any;
  showOfflineOnboarding: boolean;
  setShowOfflineOnboarding: (val: boolean) => void;
  showExitConfirm: boolean;
  setShowExitConfirm: (val: boolean) => void;
  handleCleanup: () => void;
  handleStopAlarm: (action: 'accept' | 'reject') => void;
  setCurrentView: (view: AppView) => void;
}

export const AppOverlays: React.FC<AppOverlaysProps> = ({
  currentView,
  isOfflineMode,
  remoteConfig,
  showOfflineOnboarding,
  setShowOfflineOnboarding,
  showExitConfirm,
  setShowExitConfirm,
  handleCleanup,
  handleStopAlarm,
  setCurrentView
}) => {
  const session = useSessionContext();
  const media = useMediaContext();
  const pager = usePagerContext();
  const offlineSession = useOfflineSessionContext();

  return (
    <>
      {/* Maintenance Mode Overlay (Global) */}
      <AnimatePresence mode="wait">
        {remoteConfig?.maintenanceMode && currentView !== AppView.ADMIN && (
          <MaintenanceOverlay key="maintenance" message={remoteConfig.maintenanceMessage} />
        )}
      </AnimatePresence>

      <AnimatePresence mode="popLayout">
        {/* WebRTC Connection Overlay */}
        {session.appState === 'connecting_p2p' && !isOfflineMode && (
          <ConnectingP2POverlay key="connecting_p2p" />
        )}

        {/* Media Permissions Overlay */}
        {media.permissionError && (
          <PermissionErrorOverlay 
            key="permission_error"
            error={media.permissionError} 
            onDismiss={() => media.setPermissionError(null)} 
          />
        )}

        {/* Connection Error Overlay */}
        {session.connectionError && currentView === AppView.HOME && (
          <ConnectionErrorOverlay 
            key="connection_error"
            error={session.connectionError} 
            onDismiss={() => session.cleanup(false, false)} 
          />
        )}

        {/* Incoming Pager Alert (Online) */}
        {!isOfflineMode && pager.incomingPagerAlert && (
          <IncomingPagerOverlay 
            key="incoming_pager"
            onAccept={() => handleStopAlarm('accept')}
            onReject={() => handleStopAlarm('reject')}
          />
        )}

        {/* Offline Onboarding Overlay */}
        {showOfflineOnboarding && (
          <OfflineOnboarding key="offline_onboarding" onClose={() => setShowOfflineOnboarding(false)} />
        )}

        {/* Incoming Call Request (Offline) */}
        {isOfflineMode && offlineSession.incomingRequest && offlineSession.callState === 'idle' && !offlineSession.isSuppressed && (
          <OfflineRequestOverlay 
            key="offline_request"
            callerName={offlineSession.incomingRequest.name}
            onAccept={offlineSession.acceptConnectionRequest}
            onReject={() => {
              offlineSession.rejectConnectionRequest();
              if (currentView === AppView.HOME) {
                setCurrentView(AppView.OFFLINE_MODE);
              }
            }}
            isDirectAudio={offlineSession.incomingRequest.intent === 'direct_audio'}
          />
        )}

        {/* Exit Confirmation Dialog */}
        {showExitConfirm && (
          <ExitConfirmation 
            key="exit_confirm"
            isOpen={showExitConfirm}
            onConfirm={handleCleanup}
            onCancel={() => setShowExitConfirm(false)}
          />
        )}

        {/* Offline Connecting Animation */}
        {!offlineSession.isConnected && 
         (offlineSession.callState === 'calling' || offlineSession.callState === 'connecting' || offlineSession.callState === 'requesting') && 
         !offlineSession.sessionIntent?.startsWith('direct_audio') &&
         currentView !== AppView.SESSION_ACTIVE && (
          <OfflineConnectionOverlay 
            key="offline_connection"
            callState={offlineSession.callState}
            onCancel={handleCleanup}
          />
        )}

        {/* Global direct_audio Voice Call Overlay */}
        {isOfflineMode && offlineSession.sessionIntent?.startsWith('direct_audio') && 
          ((offlineSession.sessionIntent === 'direct_audio_caller' && ['requesting', 'connecting', 'calling'].includes(offlineSession.callState || 'idle')) ||
           (offlineSession.callState === 'incoming')) && (
          <OfflineCallOverlay 
            key="offline_call"
            callState={offlineSession.callState || 'idle'} 
            callType={offlineSession.callType || null}
            isPeerRinging={offlineSession.isPeerRinging}
            onAccept={() => offlineSession.acceptCallRequest?.()}
            onReject={() => offlineSession.rejectCallRequest?.()}
            onEnd={() => offlineSession.endCall?.()}
            isDirectAudio={true}
            callerName={
              offlineSession.remotePeer?.name ||
              offlineSession.incomingRequest?.name ||
              offlineSession.discoveredPeers.find(p => p.ip === offlineSession.peerIP)?.name || 
              offlineSession.peerIP || 
              'مستخدم آخر'
            }
          />
        )}
      </AnimatePresence>
    </>
  );
};
