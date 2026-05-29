import { create } from 'zustand';
import { Capacitor } from '@capacitor/core';
import { AppView, PagerMode } from '../types';
import { settingsService } from '../services/SettingsService';
import { Preferences } from '@capacitor/preferences';
import { Device } from '@capacitor/device';
import { LocalDiscoveryService } from '../services/LocalDiscoveryService';

interface AppState {
  view: AppView;
  isDark: boolean;
  isOfflineMode: boolean;
  offlineModeType: 'devices';
  toast: { msg: string; type: 'success' | 'error' | 'info' } | null;
  confirmData: { msg: string; title?: string; resolve: (val: boolean) => void } | null;

  // Actions
  setView: (view: AppView) => void;
  setIsDark: (dark: boolean) => void;
  toggleDark: () => void;
  setIsOfflineMode: (offline: boolean) => void;
  setOfflineModeType: (type: 'devices') => void;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
  confirm: (msg: string, title?: string) => Promise<boolean>;
  setConfirmData: (data: AppState['confirmData']) => void;
  syncSettings: () => Promise<void>;
  
  // Initialization
  init: () => Promise<void>;
}

export const useAppStore = create<AppState>((set, get) => ({
  view: AppView.HOME,
  isDark: settingsService.get('isDark') ?? window.matchMedia('(prefers-color-scheme: dark)').matches,
  isOfflineMode: settingsService.get('offlineBackgroundMode') === true,
  offlineModeType: 'devices',
  toast: null,
  confirmData: null,

  setView: (view) => set({ view }),

  setIsDark: (dark) => {
    settingsService.set('isDark', dark);
    set({ isDark: dark });
  },

  toggleDark: () => {
    const next = !get().isDark;
    settingsService.set('isDark', next);
    set({ isDark: next });
  },

  setIsOfflineMode: (offline) => {
    const nextPagerMode = offline ? PagerMode.OFFLINE : PagerMode.OFF;
    settingsService.set('offlineBackgroundMode', offline);
    settingsService.set('pagerMode', nextPagerMode);
    
    // Sync to native preferences for tile synergy
    if (Capacitor.isNativePlatform()) {
        Preferences.set({ key: 'pagerMode', value: nextPagerMode });
    }
    
    set({ isOfflineMode: offline });
  },

  setOfflineModeType: (type) => set({ offlineModeType: type }),

  showToast: (msg, type = 'info') => {
    set({ toast: { msg, type } });
    setTimeout(() => {
      if (get().toast?.msg === msg) set({ toast: null });
    }, 3000);
  },

  confirm: (msg, title) => {
    return new Promise((resolve) => {
      set({ confirmData: { msg, title, resolve } });
    });
  },
  
  setConfirmData: (confirmData) => set({ confirmData }),

  syncSettings: async () => {
    await settingsService.reload();
    
    // Sync from preferences (For native tile synergy)
    if (Capacitor.isNativePlatform()) {
        try {
            const { value } = await Preferences.get({ key: 'pagerMode' });
            if (value && value !== settingsService.get('pagerMode')) {
                await settingsService.set('pagerMode', value as PagerMode, 'native_sync');
            }
        } catch(e) {}
    }

    const isDark = settingsService.get('isDark');
    const pagerMode = settingsService.get('pagerMode');
    const isOffline = pagerMode === PagerMode.OFFLINE || settingsService.get('offlineBackgroundMode') === true;
    
    set({ 
        isDark, 
        isOfflineMode: isOffline 
    });
  },

  init: async () => {
    // Add small delay on native to let bridge stabilize, especially for Android 16
    if (Capacitor.isNativePlatform()) {
        await new Promise(resolve => setTimeout(resolve, 500));
    }

    // Initial sync from settingsService which is now guaranteed to be initialized
    await settingsService.init(); // Ensure initialized

    // Sync from preferences (For native tile synergy) - Do this BEFORE setting initial state
    if (Capacitor.isNativePlatform()) {
        try {
            const { value } = await Preferences.get({ key: 'pagerMode' });
            if (value && ['OFF', 'ONLINE', 'OFFLINE'].includes(value)) {
                // If native side has a different mode (from Tile), respect it
                if (value !== settingsService.get('pagerMode')) {
                    console.log("OFFLINE: Syncing mode from native Preferences:", value);
                    await settingsService.set('pagerMode', value as PagerMode, 'native_sync');
                }
            }
        } catch(e) {
            console.error("OFFLINE: Error syncing preferences", e);
        }
    }

    const isDark = settingsService.get('isDark');
    const currentPagerMode = settingsService.get('pagerMode');
    const isOffline = currentPagerMode === PagerMode.OFFLINE || settingsService.get('offlineBackgroundMode') === true;
    
    set({ 
        isDark, 
        isOfflineMode: isOffline 
    });

    // Register event listeners for outside changes (e.g. from native sync or other parts)
    const handleSettingsChange = (e: any) => {
        const { key, value } = e.detail;
        if (key === 'isDark') {
            set({ isDark: value });
        } else if (key === 'pagerMode' || key === 'offlineBackgroundMode') {
            const isOffline = key === 'pagerMode' ? value === PagerMode.OFFLINE : value;
            set({ isOfflineMode: isOffline });
        }
    };
    window.addEventListener('app-settings-changed', handleSettingsChange as any);

    const handleOfflineToggle = (e: any) => {
        const { state } = e.detail;
        if (typeof state === 'boolean') {
            // Direct use of setIsOfflineMode to ensure settings and preferences are updated
            get().setIsOfflineMode(state);
        }
    };
    window.addEventListener('offline_toggle', handleOfflineToggle as any);

    // Register onboarding
    const hasSeenOnboarding = settingsService.get('hasSeenOnboarding');
    if (!hasSeenOnboarding) {
        set({ view: AppView.ONBOARDING });
    }

    // Sync device ID for offline discovery
    let deviceId = settingsService.get('fallbackDeviceId');
    if (!deviceId) {
        try {
            const info = await Device.getId();
            deviceId = info.identifier;
            settingsService.set('fallbackDeviceId', deviceId);
        } catch (err) {
            console.warn("Could not get device ID", err);
            deviceId = "web-" + Math.random().toString(36).substring(2, 15);
            settingsService.set('fallbackDeviceId', deviceId);
        }
    }
    if (deviceId) {
        LocalDiscoveryService.getInstance().setDeviceId(deviceId);
    }
    
    // Force a sync to Native layer now that localforage has loaded settings
    window.dispatchEvent(new CustomEvent('app-settings-changed', {
        detail: { key: 'offlinePassword', value: settingsService.get('offlinePassword') }
    }));
  }
}));
