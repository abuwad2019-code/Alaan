import fs from 'fs';

let content = fs.readFileSync('src/App.tsx', 'utf8');

const startTag = '{/* Maintenance Mode Overlay */}';
const endTag = '{/* View Transitions */}';
const startIndex = content.indexOf(startTag);
const endIndex = content.indexOf(endTag);

const newOverlays = `{/* Maintenance Mode Overlay */}
      <AnimatePresence>
        {remoteConfig?.maintenanceMode && currentView !== AppView.ADMIN && (
            <MaintenanceOverlay message={remoteConfig.maintenanceMessage} />
        )}
      </AnimatePresence>

      <div 
        className={\`w-full h-full sm:max-w-md sm:h-[90vh] sm:rounded-[3rem] sm:border \${isDark ? 'border-slate-800' : 'border-slate-200'} relative overflow-hidden shadow-2xl transition-all duration-500 flex flex-col bg-brand-light dark:bg-brand-dark\`}
      >
        {/* Overlays */}
        <AnimatePresence>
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
