import { useEffect, useCallback, useState, useRef } from 'react';
import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { StatusBar, Style } from '@capacitor/status-bar';

import { AppView, PagerMode } from '../types';
import { backgroundService } from '../services/BackgroundService';
import { settingsService } from '../services/SettingsService';

import firebaseConfigJson from "../../firebase-applet-config.json";

export const useNativeSettingsSync = (isOfflineMode: boolean) => {
    // Sync app mode to native Quick Settings tile
    useEffect(() => {
        if (Capacitor.isNativePlatform()) {
            const syncAppModeToNative = async () => {
                await new Promise(resolve => setTimeout(resolve, 1000));
                // Determine the correct mode to sync based on both useAppStore flags and current mode.
                // We should sync the settingsService 'pagerMode' directly if it has changed, rather
                // than overriding it purely based on isOfflineMode, which causes it to lose 'OFF' state.
                const currentPagerMode = settingsService.get('pagerMode');
                
                // If it disagrees with isOfflineMode and isn't OFF, fix it. But primarily trust currentPagerMode.
                let nextMode = currentPagerMode;
                if (currentPagerMode !== PagerMode.OFF) {
                    nextMode = isOfflineMode ? PagerMode.OFFLINE : PagerMode.ONLINE;
                }
                
                if (currentPagerMode !== nextMode) {
                    console.log(`APP: Syncing app mode to native storage: ${nextMode}`);
                    await settingsService.set('pagerMode', nextMode);
                }

                // Push to native UI
                const plugin = (window as any).Capacitor?.Plugins?.NativeUdp;
                if (plugin) {
                    await plugin.setPagerMode({ mode: nextMode || currentPagerMode }).catch(() => {});
                }
            };
            syncAppModeToNative();
        }
    }, [isOfflineMode]);

    // Listen for Pager Mode broadcast from native
    useEffect(() => {
        const handlePagerModeBroadcast = (e: any) => {
            // Check both e.mode and e.detail.mode as different versions of Capacitor/Native bridge handle this differently
            const mode = e.mode || (e.detail && e.detail.mode);
            if (mode) {
                console.log(`OFFLINE: Received pager mode broadcast from native: ${mode}`);
                
                // Use a custom event to notify useAppStore to update its state fully
                // This is more reliable than just setting settingsService directly
                const isOffline = mode === PagerMode.OFFLINE;
                window.dispatchEvent(new CustomEvent('offline_toggle', { detail: { state: isOffline } }));
                
                // Still set it in settings for persistence
                settingsService.set('pagerMode', mode as PagerMode, 'native_broadcast');
            }
        };

        if (Capacitor.isNativePlatform()) {
            window.addEventListener('pager_mode_changed', handlePagerModeBroadcast as any);
            return () => window.removeEventListener('pager_mode_changed', handlePagerModeBroadcast as any);
        }
    }, []);

    useEffect(() => {
        const syncSettingsToNative = async () => {
            if (Capacitor.isNativePlatform()) {
                await new Promise(resolve => setTimeout(resolve, 1000));
                const plugin = (window as any).Capacitor?.Plugins?.NativeUdp;
                const pagerCode = settingsService.get('pagerCode');
                const userName = settingsService.get('offlineUserName');
                const pagerMode = settingsService.get('pagerMode');
                const offlinePassword = settingsService.get('offlinePassword');
                const fallbackDeviceId = settingsService.get('fallbackDeviceId');
                
                // Also sync Firebase config to ensure background polling works in native layer
                const firebaseProjectId = firebaseConfigJson.projectId;
                const firebaseApiKey = firebaseConfigJson.apiKey;
                const firebaseDatabaseId = (firebaseConfigJson as any).firestoreDatabaseId || "(default)";

                try {
                    if (plugin) {
                        await plugin.syncSettings({ 
                            pagerCode, 
                            userName, 
                            pagerMode, 
                            offlinePassword,
                            fallbackDeviceId,
                            firebaseProjectId,
                            firebaseApiKey,
                            firebaseDatabaseId
                        }).catch(() => {});
                    }
                } catch (e) {
                    console.warn("Failed to sync settings to native", e);
                }
            }
        };

        // Call immediately to ensure settings are up-to-date on native side
        syncSettingsToNative();

        const handleSettingsChange = (e: any) => {
            const { key } = e.detail;
            if (['pagerCode', 'offlineUserName', 'pagerMode', 'offlinePassword', 'fallbackDeviceId'].includes(key)) {
                syncSettingsToNative();
            }
        };
        
        window.addEventListener('app-settings-changed', handleSettingsChange as any);
        return () => window.removeEventListener('app-settings-changed', handleSettingsChange as any);
    }, []);
};

export const useForegroundService = (sessionAppState: string) => {
    const isForegroundServiceRunningRef = useRef(false);

    useEffect(() => {
        if (Capacitor.isNativePlatform()) {
            const isOnlineBackgroundEnabled = settingsService.get('onlineBackgroundMode') !== false;
            
            if (isOnlineBackgroundEnabled && (sessionAppState === 'active' || sessionAppState === 'connecting_p2p')) {
                if (!isForegroundServiceRunningRef.current) {
                    const startService = async () => {
                    try {
                        // Longer delay on Android 16 to ensure system readiness
                        await new Promise(resolve => setTimeout(resolve, 2000));
                        
                        const { ForegroundService } = await import('@capawesome-team/capacitor-android-foreground-service');
                        
                        const permStatus = await ForegroundService.checkPermissions().catch(() => ({ display: 'denied' }));
                        if (permStatus.display !== 'granted') {
                            const reqResult = await ForegroundService.requestPermissions().catch(() => ({ display: 'denied' }));
                            if (reqResult.display !== 'granted') {
                                console.warn("Foreground service permission denied");
                                return;
                            }
                        }

                        try {
                            await ForegroundService.createNotificationChannel({
                                id: 'active_session_channel',
                                name: 'Active Session',
                                description: 'Notification for active calls',
                                importance: 3 
                            });
                        } catch (e) {
                            console.warn("Failed to create notification channel", e);
                        }

                        // Start with serviceType: 193 (DataSync | Microphone | Camera)
                        try {
                            await (ForegroundService.startForegroundService as any)({
                                id: 1,
                                title: 'جلسة نشطة',
                                body: 'التطبيق يعمل في الخلفية للحفاظ على الاتصال',
                                smallIcon: 'ic_stat_offline',
                                notificationChannelId: 'active_session_channel',
                                foregroundServiceType: 193 // DATA_SYNC(1) | CAMERA(64) | MICROPHONE(128)
                            });
                            isForegroundServiceRunningRef.current = true;
                            console.log("Foreground service started with mic/camera types");
                        } catch (srvErr) {
                            console.warn("Failed to start ForegroundService with types, falling back to generic", srvErr);
                            try {
                                await ForegroundService.startForegroundService({
                                    id: 1,
                                    title: 'جلسة نشطة',
                                    body: 'التطبيق يعمل في الخلفية للحفاظ على الاتصال',
                                    smallIcon: 'ic_stat_offline',
                                    notificationChannelId: 'active_session_channel'
                                });
                                isForegroundServiceRunningRef.current = true;
                            } catch (e2) {}
                        }
                    } catch (e) {
                        console.error("Fatal failure in foreground service logic", e);
                    }
                    };
                    startService();
                }
            } else {
                if (isForegroundServiceRunningRef.current) {
                    const stopService = async () => {
                    try {
                        const { ForegroundService } = await import('@capawesome-team/capacitor-android-foreground-service');
                        await ForegroundService.stopForegroundService().catch(() => {});
                        isForegroundServiceRunningRef.current = false;
                        console.log("Foreground service stopped");
                    } catch (e) {
                        console.warn("Failed to stop foreground service", e);
                    }
                    };
                    stopService();
                }
            }
        }
    }, [sessionAppState]);
};

export const useHardwareBackButton = (
    currentViewRef: React.MutableRefObject<AppView>,
    handleCleanupRef: React.MutableRefObject<() => void>,
    handleJoinCancelRef: React.MutableRefObject<() => void>,
    setCurrentView: (view: AppView) => void,
    setShowExitConfirm: (show: boolean) => void,
    setIsOfflineMode?: (val: boolean) => void
) => {
    useEffect(() => {
        if (!Capacitor.isNativePlatform()) return;

        let hardwareBackTimer: any = null;

        const setupListener = async () => {
            const listener = await CapApp.addListener('backButton', ({ canGoBack }) => {
                const current = currentViewRef.current;
                
                if (current === AppView.SESSION_ACTIVE) {
                    // Let useSessionLifecycle handle back button during session
                    return;
                }

                if (current === AppView.HOME || current === AppView.ONBOARDING || current === AppView.ADMIN) {
                    if (hardwareBackTimer) clearTimeout(hardwareBackTimer);
                    CapApp.exitApp();
                } else if (current === AppView.HOST_WAITING) {
                    handleCleanupRef.current();
                } else if (current === AppView.JOIN_ENTER_CODE) {
                    handleJoinCancelRef.current();
                    setCurrentView(AppView.HOME);
                } else if (current === AppView.OFFLINE_MODE) {
                    // Direct escape to HOME and turn off searching mode 
                    // This prevents the "disappear and reappear" loop
                    if (setIsOfflineMode) setIsOfflineMode(false);
                    setCurrentView(AppView.HOME);
                } else if (canGoBack) {
                    window.history.back();
                } else {
                    CapApp.exitApp();
                }
            });
            return listener;
        };

        const listenerPromise = setupListener();

        return () => {
            listenerPromise.then(l => l.remove());
            if (hardwareBackTimer) clearTimeout(hardwareBackTimer);
        };
    }, [setCurrentView, setShowExitConfirm, currentViewRef, handleCleanupRef, handleJoinCancelRef]);
};

export const useThemeSync = (isDark: boolean) => {
    useEffect(() => {
        // Apply dark class to HTML for Tailwind
        if (isDark) {
            document.documentElement.classList.add('dark');
        } else {
            document.documentElement.classList.remove('dark');
        }

        if (Capacitor.isNativePlatform()) {
            const updateStatusBar = async () => {
                try {
                    await StatusBar.setStyle({ style: isDark ? Style.Dark : Style.Light });
                    await StatusBar.setBackgroundColor({ color: isDark ? '#0f172a' : '#ffffff' });
                } catch (e) {
                    console.warn("Status bar sync failed", e);
                }
            };
            updateStatusBar();
        }
        
        const metaThemeColor = document.querySelector('meta[name="theme-color"]');
        if (metaThemeColor) {
            metaThemeColor.setAttribute('content', isDark ? '#0f172a' : '#ffffff');
        }
    }, [isDark]);
};
