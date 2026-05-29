import { Capacitor } from '@capacitor/core';
import { settingsService } from './SettingsService';
import { NativeUdp } from './NativeUdp';

class BackgroundService {
    private static instance: BackgroundService;
    private isServiceRunning = false;

    private constructor() {}

    public static getInstance(): BackgroundService {
        if (!BackgroundService.instance) {
            BackgroundService.instance = new BackgroundService();
        }
        return BackgroundService.instance;
    }

    public async startOfflineService() {
        if (!Capacitor.isNativePlatform()) return;
        if (this.isServiceRunning) return;

        try {
            await NativeUdp.startService();
            this.isServiceRunning = true;
            console.log('OFFLINE: Native UDP Foreground service started');
        } catch (e) {
            console.error('OFFLINE: Failed to start native UDP service', e);
        }
    }

    public async stopOfflineService() {
        if (!Capacitor.isNativePlatform()) return;
        if (!this.isServiceRunning) return;

        try {
            await NativeUdp.stopService();
            this.isServiceRunning = false;
            console.log('OFFLINE: Native UDP Foreground service stopped');
        } catch (e) {
            console.error('OFFLINE: Failed to stop native UDP service', e);
        }
    }

    public async updateNotification(body: string) {
        // Notification is handled by the NativeUdpService now, but we can still use this if needed
        // For simplicity, we just let NativeUdpService handle its own notification.
    }

    public async cancelCallNotification() {
        if (!Capacitor.isNativePlatform()) return;
        try {
            await NativeUdp.cancelCallNotification();
        } catch (e) {
            console.error('OFFLINE: Failed to cancel call notification', e);
        }
    }

    public async setBusy(isBusy: boolean) {
        if (!Capacitor.isNativePlatform()) return;
        try {
            await NativeUdp.setBusy({ isBusy });
            console.log(`OFFLINE: Native busy status updated to: ${isBusy}`);
        } catch (e) {
            console.error('OFFLINE: Failed to set native busy status', e);
        }
    }
}

export const backgroundService = BackgroundService.getInstance();
