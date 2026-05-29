import { Device } from '@capacitor/device';
import { settingsService } from '../services/SettingsService';

export const getDeviceId = async (): Promise<string> => {
    try {
        const info = await Device.getId();
        return info.identifier;
    } catch (e) {
        // Fallback for web or if permission denied
        let fallbackId = await settingsService.get('fallbackDeviceId') as string | null;
        if (!fallbackId) {
            fallbackId = 'web-' + Math.random().toString(36).substring(2, 15);
            await settingsService.set('fallbackDeviceId', fallbackId);
        }
        return fallbackId;
    }
};
