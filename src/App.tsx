import { useNativeSettingsSync, useForegroundService, useHardwareBackButton, useThemeSync } from './hooks/useAppLifecycle';
import { useNativeSignals } from './hooks/useNativeSignals';
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { StatusBar, Style } from '@capacitor/status-bar';
import { motion, AnimatePresence } from 'framer-motion';
import { AppView } from './types';
import { settingsService } from './services/SettingsService';
import { adminService } from './services/adminService';

// Contexts
import { AppProvider, useAppContext } from './contexts/AppContext';
import { SessionProvider, useSessionContext } from './contexts/SessionContext';
import { MediaProvider, useMediaContext } from './contexts/MediaContext';
import { OfflineSessionProvider, useOfflineSessionContext } from './contexts/OfflineSessionContext';
import { AudioProvider, useAudioContext } from './contexts/AudioContext';
import { PagerProvider, usePagerContext } from './contexts/PagerContext';

// Views
import { HomeView } from './views/HomeView';
import { HostView } from './views/HostView';
import { JoinView } from './views/JoinView';
import { SessionView } from './views/SessionView';
import { OnboardingView } from './views/OnboardingView';
import { OfflineModeView } from './views/OfflineModeView';
import AdminView from './views/AdminView';

// Components & Overlays
import { AppOverlays } from './components/app-overlays/AppOverlays';
import { getDeviceId } from './utils/device';
import { db } from './services/firebaseConfig';
import { doc, setDoc, serverTimestamp } from 'firebase/firestore';
import { PrivacyScreen } from '@capacitor-community/privacy-screen';
import { SplashScreen } from '@capacitor/splash-screen';
import { keyExchangeService } from './services/KeyExchangeService';

// Hooks
import { useViewRouter, useOfflineViewRouter } from './hooks/useViewRouter';

const AppLifecycle: React.FC<{ 
  pager: any, 
  offlineSession: any, 
  session: any, 
  media: any,
  syncSettings: () => void,
  setIsOfflineMode: (off: boolean) => void,
  setCurrentView: (v: AppView) => void,
  currentView: AppView,
  isOfflineMode: boolean
}> = ({ pager, offlineSession, session, media, syncSettings, setIsOfflineMode, setCurrentView, currentView, isOfflineMode }) => {
  const [isCleaningUp, setIsCleaningUp] = useState(false);
  const [pendingJoinCode, setPendingJoinCode] = useState<string | null>(null);
  const [isCheckingPending, setIsCheckingPending] = useState(false);
  
  const currentViewRef = useRef<AppView>(currentView);
  useEffect(() => { currentViewRef.current = currentView; }, [currentView]);

  useNativeSignals(
    pager,
    offlineSession,
    setIsOfflineMode,
    setCurrentView,
    setPendingJoinCode,
    setIsCheckingPending
  );

  const globalRouter = useViewRouter(
    session, 
    isOfflineMode, 
    isCleaningUp, 
    setCurrentView, 
    media.stopAll
  );

  useEffect(() => { globalRouter.syncView(currentView); }, [currentView, globalRouter]);

  useOfflineViewRouter(
    offlineSession,
    isOfflineMode, 
    isCleaningUp, 
    setCurrentView, 
    currentView
  );

  useEffect(() => {
    const handleSync = () => syncSettings();
    const listener = CapApp.addListener('appStateChange', (state) => { if (state.isActive) handleSync(); });
    handleSync();
    return () => { listener.then(l => l.remove()); };
  }, [syncSettings]);

  return null;
};

const MainApp: React.FC = () => {
  const { 
    view: currentView, 
    setView: setCurrentView, 
    isDark, 
    setIsDark,
    isOfflineMode,
    setIsOfflineMode,
    syncSettings
  } = useAppContext();

  // --- Contexts ---
  const audio = useAudioContext();
  const pager = usePagerContext();
  const media = useMediaContext();
  const session = useSessionContext();
  const offlineSession = useOfflineSessionContext();

  const [showExitConfirm, setShowExitConfirm] = useState(false);
  const [isCleaningUp, setIsCleaningUp] = useState(false);
  const [showOfflineOnboarding, setShowOfflineOnboarding] = useState(false);
  const [remoteConfig, setRemoteConfig] = useState<any>(null);

  const handleCleanup = useCallback(async () => {
    if (isCleaningUp) return;
    setIsCleaningUp(true);
    setShowExitConfirm(false);
    keyExchangeService.reset();
    try {
        if (!isOfflineMode) await session.endSession(media.stopAll);
        else { offlineSession.cleanup(); media.stopAll(); }
        // If we are already in OFFLINE_MODE (discovery) or ending a session in offline mode, 
        // we should go back to HOME. 
        setCurrentView(AppView.HOME);
    } finally {
        setTimeout(() => setIsCleaningUp(false), 800);
    }
  }, [isOfflineMode, session, media, offlineSession, setCurrentView, isCleaningUp]);

  const handleJoinCancel = useCallback(() => {
    if (!isOfflineMode) session.cancelJoinSession();
  }, [isOfflineMode, session]);

  const handleCleanupRef = useRef(handleCleanup);
  const handleJoinCancelRef = useRef(handleJoinCancel);
  const currentViewRef = useRef(currentView);

  useEffect(() => { handleCleanupRef.current = handleCleanup; }, [handleCleanup]);
  useEffect(() => { handleJoinCancelRef.current = handleJoinCancel; }, [handleJoinCancel]);
  useEffect(() => { currentViewRef.current = currentView; }, [currentView]);

  useNativeSettingsSync(isOfflineMode);
  useForegroundService(session.appState);
  useThemeSync(isDark);
  useHardwareBackButton(currentViewRef, handleCleanupRef, handleJoinCancelRef, setCurrentView, setShowExitConfirm, setIsOfflineMode);

  useEffect(() => {
    const init = async () => {
      if (Capacitor.isNativePlatform()) {
        await new Promise(r => setTimeout(r, 1000));
        PrivacyScreen.disable().catch(() => {});
        StatusBar.setOverlaysWebView({ overlay: true }).catch(() => {});
      }
    };
    init();
    
    const hideSplash = async () => {
        if (Capacitor.isNativePlatform()) SplashScreen.hide().catch(() => {});
        const loader = document.getElementById('initial-loader');
        if (loader) {
            await new Promise(r => setTimeout(r, 500));
            loader.style.opacity = '0';
            await new Promise(r => setTimeout(r, 400));
            loader.remove();
        }
    };
    hideSplash();
  }, []);

  useEffect(() => {
    const unsubscribe = adminService.onConfigChanged(setRemoteConfig);
    return () => unsubscribe();
  }, []);

  return (
    <div dir="rtl" className={`w-full h-screen ${isDark ? 'dark' : ''} flex justify-center items-center overflow-hidden transition-all duration-500 relative bg-brand-light dark:bg-brand-dark`}>
      <AppLifecycle 
        pager={pager} offlineSession={offlineSession} session={session} media={media} 
        syncSettings={syncSettings} setIsOfflineMode={setIsOfflineMode} 
        setCurrentView={setCurrentView} currentView={currentView}
        isOfflineMode={isOfflineMode}
      />

      <AppOverlays 
        currentView={currentView} isOfflineMode={isOfflineMode} remoteConfig={remoteConfig}
        showOfflineOnboarding={showOfflineOnboarding} setShowOfflineOnboarding={setShowOfflineOnboarding}
        showExitConfirm={showExitConfirm} setShowExitConfirm={setShowExitConfirm}
        handleCleanup={handleCleanup} setCurrentView={setCurrentView}
        handleStopAlarm={(a) => pager.respondToRing(a).then(() => a === 'accept' && setCurrentView(AppView.JOIN_ENTER_CODE))}
      />

      <div className="w-full h-full relative overflow-hidden flex flex-col bg-brand-light dark:bg-brand-dark">
        <AnimatePresence mode="wait">
          <motion.div
            key={currentView}
            initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }}
            transition={{ duration: 0.3, ease: "easeInOut" }}
            className="flex-1 flex flex-col min-h-0"
          >
            {currentView === AppView.ONBOARDING && <OnboardingView onFinish={() => { settingsService.set('hasSeenOnboarding', true); setCurrentView(AppView.HOME); }} />}
            {currentView === AppView.HOME && (
                <HomeView
                    onHost={() => setCurrentView(isOfflineMode ? AppView.OFFLINE_MODE : AppView.HOST_WAITING)}
                    onJoin={() => setCurrentView(isOfflineMode ? AppView.OFFLINE_MODE : AppView.JOIN_ENTER_CODE)}
                    onAdmin={() => setCurrentView(AppView.ADMIN)}
                    toggleTheme={() => setIsDark((prev) => !prev)}
                    isDarkMode={isDark} isOfflineMode={isOfflineMode}
                    toggleOfflineMode={() => {
                        const next = !isOfflineMode;
                        setIsOfflineMode(next);
                        if (next && !settingsService.get('hasSeenOfflineOnboarding')) setShowOfflineOnboarding(true);
                    }}
                />
            )}
            {!isOfflineMode && (currentView === AppView.HOST_WAITING || currentView === AppView.HOST_INCOMING) && (
                <HostView
                  viewMode={currentView} onStartHosting={(p) => session.startHosting(p)} sessionPassword={session.sessionPassword}
                  onCancel={handleCleanup} onAccept={() => session.acceptIncoming()} onReject={session.rejectIncoming}
                  isReady={session.appState === 'waiting_for_guest'} onRingFriend={pager.sendRing} onCancelRing={pager.cancelRing}
                />
            )}
            {!isOfflineMode && currentView === AppView.JOIN_ENTER_CODE && (
                <JoinView
                  onConnect={(p, onError) => session.joinSession(p).catch(e => onError(e.message || "فشل الانضمام"))}
                  onBack={handleCleanup} onCancel={handleJoinCancel} appState={session.appState}
                  externalError={session.connectionError}
                />
            )}
            {isOfflineMode && currentView === AppView.OFFLINE_MODE && <OfflineModeView onCancel={handleCleanup} />}
            {currentView === AppView.SESSION_ACTIVE && <SessionView onEndSession={handleCleanup} isOfflineMode={isOfflineMode} />}
            {currentView === AppView.ADMIN && <AdminView onBack={() => setCurrentView(AppView.HOME)} />}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
};

export const App: React.FC = () => (
  <AppProvider>
    <AudioProvider>
      <PagerProvider>
        <MediaProvider>
          <SessionProvider>
            <OfflineSessionProvider>
              <MainApp />
            </OfflineSessionProvider>
          </SessionProvider>
        </MediaProvider>
      </PagerProvider>
    </AudioProvider>
  </AppProvider>
);

// End of App.tsx
