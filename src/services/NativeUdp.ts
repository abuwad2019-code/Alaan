import { registerPlugin } from '@capacitor/core';

export interface NativeUdpPlugin {
  requestPermissions(): Promise<{ nearby: string }>;
  acquireWifiLocks(): Promise<void>;
  releaseWifiLocks(): Promise<void>;
  refreshLocks(): Promise<void>;
  startService(): Promise<void>;
  stopService(): Promise<void>;
  stopServiceExplicitly(): Promise<void>;
  setPagerMode(options: { mode: string }): Promise<void>;
  setSchedule(options: { schedule: string }): Promise<void>;
  syncSettings(options: { 
    pagerCode?: string; 
    userName?: string; 
    pagerMode?: string;
    firebaseProjectId?: string;
    firebaseApiKey?: string;
    firebaseDatabaseId?: string;
  }): Promise<void>;
  sendPacket(options: { ip: string; message: string }): Promise<void>;
  getPendingSignal(): Promise<{ 
    signal: string | null; 
    ip: string | null; 
    isAccepting: boolean; 
    isRejecting: boolean; 
  }>;
  cancelCallNotification(): Promise<void>;
  setBusy(options: { isBusy: boolean }): Promise<void>;
  showChatNotification(options: { title: string; body: string }): Promise<void>;
  addListener(eventName: 'onMessage', listenerFunc: (data: { data: string; ip: string }) => void): Promise<any>;
}

let NativeUdp: NativeUdpPlugin;
if ((window as any).Capacitor?.Plugins?.NativeUdp) {
  NativeUdp = (window as any).Capacitor.Plugins.NativeUdp;
} else {
  NativeUdp = registerPlugin<NativeUdpPlugin>('NativeUdp');
}

export { NativeUdp };
