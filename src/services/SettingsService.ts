import localforage from 'localforage';
import { Capacitor } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';
import { PagerMode, PagerSchedule, StickerCollection } from '../types';

export interface AppSettings {
  pagerCode: string | null;
  bgMode: boolean;
  msgSound: boolean;
  ringtoneTemplate: string;
  customRingtoneData: string | null;
  chatBackground: string | null;
  offlineUserName: string;
  offlinePassword: string | null;
  isDark: boolean;
  hasSeenOnboarding: boolean;
  hasSeenOfflineOnboarding: boolean;
  offlineBackgroundMode: boolean;
  offlineVisibility: boolean;
  offlineDiscoveryCode: string | null;
  onlineBackgroundMode: boolean;
  fcmToken: string | null;
  cached_font_css: string | null;
  fallbackDeviceId: string | null;
  isPagerCodeSynced: boolean;
  lastSyncDate: string | null;
  pagerMode: PagerMode;
  pagerSchedule: PagerSchedule | null;
  showChatPreview: boolean;
  stickerCollections: StickerCollection[];
}

const DEFAULT_SETTINGS: AppSettings = {
  pagerCode: null,
  bgMode: true,
  msgSound: true,
  ringtoneTemplate: 'alaan',
  customRingtoneData: null,
  chatBackground: null,
  offlineUserName: '',
  offlinePassword: null,
  isDark: true,
  hasSeenOnboarding: false,
  hasSeenOfflineOnboarding: false,
  offlineBackgroundMode: false,
  offlineVisibility: true,
  offlineDiscoveryCode: null,
  onlineBackgroundMode: true,
  fcmToken: null,
  cached_font_css: null,
  fallbackDeviceId: null,
  isPagerCodeSynced: true,
  lastSyncDate: null,
  pagerMode: PagerMode.OFF,
  pagerSchedule: {
    enabled: false,
    days: {
      '0': [], '1': [], '2': [], '3': [], '4': [], '5': [], '6': []
    }
  },
  showChatPreview: true,
  stickerCollections: [],
};

class SettingsService {
  private store: LocalForage;
  private settings: AppSettings = { ...DEFAULT_SETTINGS };
  private initialized = false;

  constructor() {
    this.store = localforage.createInstance({
      name: 'AlaanApp',
      storeName: 'settings'
    });
    this.primeCacheFromLocalStorage();
  }

  private primeCacheFromLocalStorage() {
    // Synchronously prime settings from localStorage for immediate access before init()
    const keys = Object.keys(DEFAULT_SETTINGS) as (keyof AppSettings)[];
    for (const key of keys) {
      const localVal = localStorage.getItem(key);
      if (localVal !== null) {
        try {
          if (typeof DEFAULT_SETTINGS[key] === 'boolean') {
            (this.settings as any)[key] = localVal === 'true';
          } else if (typeof DEFAULT_SETTINGS[key] === 'number') {
            (this.settings as any)[key] = parseFloat(localVal);
          } else if (typeof DEFAULT_SETTINGS[key] === 'object' && DEFAULT_SETTINGS[key] !== null) {
              if (localVal.startsWith('{') || localVal.startsWith('[')) {
                (this.settings as any)[key] = JSON.parse(localVal);
              } else {
                (this.settings as any)[key] = localVal;
              }
          } else {
            (this.settings as any)[key] = localVal;
          }
        } catch (e) {
          // Fallback to default if parse fails
        }
      }
    }
  }

  private initPromise: Promise<void> | null = null;

  async init(): Promise<void> {
    if (this.initPromise && this.initialized) return this.initPromise;
    
    this.initPromise = (async () => {
      try {
        // Migrate from localStorage if needed
        await this.migrateFromLocalStorage();
        await this.reload();

        // Generate discovery code if missing
        if (!this.settings.offlineDiscoveryCode) {
          const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // Avoid ambiguous letters/numbers
          let code = 'AL-';
          for (let i = 0; i < 4; i++) {
            code += chars.charAt(Math.floor(Math.random() * chars.length));
          }
          await this.set('offlineDiscoveryCode', code);
        }

        this.initialized = true;
      } catch (error) {
        console.error('SettingsService initialization failed:', error);
        this.initialized = true; // Mark as initialized anyway to avoid blocking
      }
    })();

    return this.initPromise;
  }

  async reload(): Promise<void> {
    const keys = Object.keys(DEFAULT_SETTINGS) as (keyof AppSettings)[];
    for (const key of keys) {
      try {
        const val = await this.store.getItem(key);
        if (val !== null && val !== undefined) {
          (this.settings as any)[key] = val;
        }
      } catch (e) {
        console.error(`Error loading setting ${key}:`, e);
      }
    }
  }

  private async migrateFromLocalStorage() {
    const migrated = await this.store.getItem('migratedFromLocal');
    if (migrated) return;

    const keys = Object.keys(DEFAULT_SETTINGS) as (keyof AppSettings)[];
    for (const key of keys) {
      const localVal = localStorage.getItem(key);
      if (localVal !== null) {
        if (key === 'bgMode' || key === 'msgSound' || key === 'hasSeenOnboarding') {
          await this.store.setItem(key, localVal === 'true');
        } else if (key === 'isDark') {
          await this.store.setItem(key, localVal === 'true');
        } else {
          await this.store.setItem(key, localVal);
        }
      }
    }
    await this.store.setItem('migratedFromLocal', true);
  }

  get<K extends keyof AppSettings>(key: K): AppSettings[K] {
    // If we have a primed value, return it even if not fully initialized (migrated from localforage)
    // This avoids false-positive warnings during app startup while still maintaining the cache.
    return this.settings[key];
  }

  async set<K extends keyof AppSettings>(key: K, value: AppSettings[K], source?: string): Promise<void> {
    try {
      this.settings[key] = value;
      await this.store.setItem(key, value);
      
      // Sync primitive types or simple objects to localStorage for synchronous priming at next boot
      if (typeof value === 'boolean' || typeof value === 'string' || typeof value === 'number') {
        localStorage.setItem(key, String(value));
      } else if (value !== null && value !== undefined) {
        localStorage.setItem(key, JSON.stringify(value));
      } else {
        localStorage.removeItem(key);
      }

      // Sync to native preferences for background service and tile synergy
      if (Capacitor.isNativePlatform()) {
          const syncKeys = ['pagerMode', 'offlineVisibility', 'offlineDiscoveryCode', 'offlineUserName', 'offlinePassword', 'fallbackDeviceId'];
          if (syncKeys.includes(key)) {
              const strValue = typeof value === 'string' ? value : JSON.stringify(value);
              Preferences.set({ key, value: strValue }).catch(() => {});
          }
      }

      // Dispatch event for reactive updates
      window.dispatchEvent(new CustomEvent('app-settings-changed', { 
        detail: { key, value, source } 
      }));
    } catch (error) {
      console.error(`Error saving setting ${key}:`, error);
    }
  }

  async remove(key: keyof AppSettings): Promise<void> {
    try {
      (this.settings as any)[key] = DEFAULT_SETTINGS[key];
      await this.store.removeItem(key);
      localStorage.removeItem(key);

      window.dispatchEvent(new CustomEvent('app-settings-changed', { 
        detail: { key, value: DEFAULT_SETTINGS[key] } 
      }));
    } catch (error) {
      console.error(`Error removing setting ${key}:`, error);
    }
  }
}

export const settingsService = new SettingsService();
