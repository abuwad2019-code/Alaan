import fs from 'fs';

let content = fs.readFileSync('src/App.tsx', 'utf8');

const imports = `import { MaintenanceOverlay } from './components/app-overlays/MaintenanceOverlay';
import { ConnectingP2POverlay } from './components/app-overlays/ConnectingP2POverlay';
import { PermissionErrorOverlay } from './components/app-overlays/PermissionErrorOverlay';
import { ConnectionErrorOverlay } from './components/app-overlays/ConnectionErrorOverlay';
import { IncomingPagerOverlay } from './components/app-overlays/IncomingPagerOverlay';
import { OfflineRequestOverlay } from './components/app-overlays/OfflineRequestOverlay';
import { OfflineConnectionOverlay } from './components/app-overlays/OfflineConnectionOverlay';\n`;

// Insert imports right after the first line (or other imports)
const lastImportIndex = content.lastIndexOf("import { SplashScreen } from '@capacitor/splash-screen';");
const insertIndex = content.indexOf('\n', lastImportIndex) + 1;
content = content.slice(0, insertIndex) + imports + content.slice(insertIndex);

const startTag = '{/* Maintenance Mode Overlay */}';
const endTag = '{/* View Transitions */}';
const startIndex = content.indexOf(startTag);
const endIndex = content.indexOf(endTag);

const newOverlays = `{/* Maintenance Mode Overlay */}
      <AnimatePresence>
        {remoteConfig?.maintenanceMode && currentView !== AppView.ADMIN && (
            <MaintenanceOverlay message={remoteConfig.maintenanceMessage} />
        )}

        {session.appState === 'connecting_p2p' && !isOfflineMode && (
            <ConnectingP2POverlay />
        )}

        {media.permissionError && (
            <PermissionErrorOverlay 
                error={media.permissionError} 
                onDismiss={() => media.setPermissionError(null)} 
            />
        )}

        {session.connectionError && currentView === (AppView.HOME as any) && (
            <ConnectionErrorOverlay 
                error={session.connectionError} 
                onDismiss={() => session.cleanup(false, false)} 
            />
        )}

        {!isOfflineMode && pager.incomingPagerAlert && (
            <IncomingPagerOverlay 
                onAccept={() => handleStopAlarm('accept')}
                onReject={() => handleStopAlarm('reject')}
            />
        )}

        {showOfflineOnboarding && (
            <OfflineOnboarding onClose={() => setShowOfflineOnboarding(false)} />
        )}

        {isOfflineMode && offlineSession.incomingRequest && offlineSession.callState === 'idle' && !offlineSession.isSuppressed && !isCheckingPending && (
            <OfflineRequestOverlay 
                callerName={offlineSession.incomingRequest.name}
                onAccept={offlineSession.acceptConnectionRequest}
                onReject={() => {
                    offlineSession.rejectConnectionRequest();
                    if (currentView === AppView.HOME) {
                        setCurrentView(AppView.OFFLINE_MODE as any);
                    }
                }}
            />
        )}

        <ExitConfirmation 
          isOpen={showExitConfirm}
          onConfirm={handleCleanup}
          onCancel={() => setShowExitConfirm(false)}
        />

        {!offlineSession.isConnected && (offlineSession.callState === 'calling' || offlineSession.callState === 'connecting') && currentView !== (AppView.SESSION_ACTIVE as any) && (
            <OfflineConnectionOverlay 
                callState={offlineSession.callState}
                onCancel={handleCleanup}
            />
        )}
      </AnimatePresence>

      `;

content = content.slice(0, startIndex) + newOverlays + content.slice(endIndex);
fs.writeFileSync('src/App.tsx', content);
