import { DB_PATHS } from '../constants';
import { SessionStatus, SessionData } from '../types';
import { PagerService } from './PagerService';
import { SessionSignalingService } from './SessionSignalingService';
import { settingsService } from './SettingsService';
import { getDeviceId } from '../utils/device';

export class SignalingManager {
  private pagerService: PagerService;
  private sessionService: SessionSignalingService;
  private connectionListener: any = null;

  constructor() {
    this.pagerService = new PagerService();
    this.sessionService = new SessionSignalingService();

    // With Firestore, we don't have a direct .info/connected but we can monitor connectivity via window events
    // and sync when we are authenticated.
    const handleOnline = () => {
        console.log("SIGNALING: Network back online, syncing...");
        this.syncPagerCode();
    };
    window.addEventListener('online', handleOnline);
    this.connectionListener = () => window.removeEventListener('online', handleOnline);

    // Initial sync
    setTimeout(() => this.syncPagerCode(), 2000);
  }

  async syncPagerCode(): Promise<void> {
    const pagerCode = settingsService.get('pagerCode');
    if (!pagerCode) {
      await settingsService.set('isPagerCodeSynced', true);
      return;
    }

    const isSynced = settingsService.get('isPagerCodeSynced');
    const lastSyncDate = settingsService.get('lastSyncDate');
    
    // Check if we need to sync:
    // 1. Not synced yet
    // 2. Or it's been more than 24 hours since last sync (Daily sync requirement)
    const now = new Date();
    const lastSync = lastSyncDate ? new Date(lastSyncDate) : new Date(0);
    const isStale = (now.getTime() - lastSync.getTime()) > (24 * 60 * 60 * 1000);

    if (isSynced && !isStale) return;

    try {
      console.log("SIGNALING: Syncing pager code to Firebase...", pagerCode);
      const deviceId = await getDeviceId();
      
      // Check if someone else took it while we were offline
      const { status, deviceId: existingDeviceId } = await this.checkPagerStatus(pagerCode);
      if (existingDeviceId && existingDeviceId !== deviceId) {
        console.warn("SIGNALING: Pager code conflict during sync. Code is owned by another device.");
        // We don't force overwrite if it's not ours. 
        // We mark as unsynced so the user sees the warning in settings or home.
        await settingsService.set('isPagerCodeSynced', false);
        return;
      }

      await this.registerPagerCode(pagerCode, deviceId);
      await settingsService.set('isPagerCodeSynced', true);
      await settingsService.set('lastSyncDate', now.toISOString());
      console.log("SIGNALING: Pager code synced successfully.");
    } catch (error) {
      console.error("SIGNALING: Sync failed, will retry on next connection", error);
    }
  }

  // --- Session Methods (Delegated) ---
  prepareSession(sessionId: string, password?: string): void {
    this.sessionService.prepareSession(sessionId, password);
  }

  async initializeSession(sessionId: string, password?: string, hostName?: string): Promise<void> {
    await this.sessionService.initializeSession(sessionId, password, hostName);
  }

  onSessionUpdate(callback: (data: SessionData) => void): void {
    this.sessionService.onSessionUpdate(callback);
  }

  async cancelDisconnectHandler(): Promise<void> {
    await this.sessionService.cancelDisconnectHandler();
  }

  async setSessionOffer(sessionId: string, offer: RTCSessionDescriptionInit, publicKey?: string): Promise<void> {
    await this.sessionService.setSessionOffer(sessionId, offer, publicKey);
  }

  async updateSessionOffer(sessionId: string, offer: RTCSessionDescriptionInit): Promise<void> {
    await this.sessionService.updateSessionOffer(sessionId, offer);
  }

  async updateSessionAnswer(sessionId: string, answer: RTCSessionDescriptionInit): Promise<void> {
    await this.sessionService.updateSessionAnswer(sessionId, answer);
  }

  async updateStatus(status: SessionStatus): Promise<void> {
    await this.sessionService.updateStatus(status);
  }

  async updateLastActive(): Promise<void> {
    await this.sessionService.updateLastActive();
  }

  async clearCandidates(): Promise<void> {
    await this.sessionService.clearCandidates();
  }

  async resetSession(): Promise<void> {
    await this.sessionService.resetSession();
  }

  async resetSessionForNewGuest(): Promise<void> {
    await this.sessionService.resetSessionForNewGuest();
  }

  async withdrawJoinRequest(sessionId: string): Promise<void> {
    await this.sessionService.withdrawJoinRequest(sessionId);
  }

  async checkSessionExists(sessionId: string): Promise<boolean> {
    return await this.sessionService.checkSessionExists(sessionId);
  }

  async getSessionData(sessionId: string, password?: string): Promise<SessionData | null> {
    return await this.sessionService.getSessionData(sessionId, password);
  }

  async joinSession(sessionId: string, answer: RTCSessionDescriptionInit, publicKey?: string, guestName?: string): Promise<void> {
    await this.sessionService.joinSession(sessionId, answer, publicKey, guestName);
  }

  async sendCandidate(role: 'host' | 'guest', candidate: RTCIceCandidate): Promise<void> {
    await this.sessionService.sendCandidate(role, candidate);
  }

  async sendRelayMessage(sessionId: string, message: any): Promise<void> {
    await this.sessionService.sendRelayMessage(sessionId, message);
  }

  onRelayMessage(sessionId: string, role: 'host' | 'guest', callback: (message: any) => void): void {
    this.sessionService.onRelayMessage(sessionId, role, callback);
  }

  // --- Pager Methods (Delegated) ---
  async registerPagerCode(myCode: string, deviceId: string): Promise<{ success: boolean, error?: string, suggestion?: string }> {
    try {
      const result = await this.pagerService.registerPagerCode(myCode, deviceId);
      if (result.success) {
        await settingsService.set('isPagerCodeSynced', true);
      } else {
        await settingsService.set('isPagerCodeSynced', false);
      }
      return result;
    } catch (error) {
      console.error("SIGNALING: Failed to register pager code in Firebase", error);
      await settingsService.set('isPagerCodeSynced', false);
      return { success: false, error: 'FIREBASE_ERROR' };
    }
  }

  async unregisterPagerCode(myCode: string): Promise<void> {
    await this.pagerService.unregisterPagerCode(myCode);
  }

  async setPagerBusy(myCode: string, isBusy: boolean): Promise<void> {
    await this.pagerService.setPagerBusy(myCode, isBusy);
  }

  async checkPagerStatus(targetCode: string): Promise<{ status: 'online' | 'offline' | 'busy' | 'not_found', hasToken: boolean, deviceId?: string }> {
    return await this.pagerService.checkPagerStatus(targetCode);
  }

  async sendPagerRing(targetCode: string, senderId: string, sessionId?: string): Promise<void> {
    await this.pagerService.sendPagerRing(targetCode, senderId, sessionId);
  }

  async stopPagerRing(targetCode: string): Promise<void> {
    await this.pagerService.stopPagerRing(targetCode);
  }

  async getRingStatus(targetCode: string): Promise<string | null> {
    return await this.pagerService.getRingStatus(targetCode);
  }

  async respondToPager(myCode: string, response: 'accepted' | 'rejected' | 'delivered'): Promise<void> {
    await this.pagerService.respondToPager(myCode, response);
  }

  onPagerStatusChange(targetCode: string, callback: (status: string | null) => void): void {
    this.pagerService.onPagerStatusChange(targetCode, callback);
  }

  onIncomingPager(myCode: string, callback: (data: { status: string, senderId: string } | null) => void): void {
    this.pagerService.onIncomingPager(myCode, callback);
  }

  // --- Listeners (Delegated) ---
  onStatusChange(callback: (status: SessionStatus | null) => void): void {
    this.sessionService.onStatusChange(callback);
  }

  onOffer(callback: (offer: RTCSessionDescriptionInit) => void): void {
    this.sessionService.onOffer(callback);
  }

  onAnswer(callback: (answer: RTCSessionDescriptionInit) => void): void {
    this.sessionService.onAnswer(callback);
  }

  onPK(role: 'host' | 'guest', callback: (pk: string) => void): void {
    this.sessionService.onPK(role, callback);
  }

  onCandidates(role: 'host' | 'guest', callback: (candidate: RTCIceCandidateInit) => void): void {
    this.sessionService.onCandidates(role, callback);
  }

  // --- Cleanup ---
  cleanup(): void {
    if (this.connectionListener) {
      this.connectionListener();
      this.connectionListener = null;
    }
    this.sessionService.cleanup();
    this.pagerService.cleanup();
    console.log("SIGNALING: Cleanup complete.");
  }
  
  async deleteSession(sessionId?: string): Promise<void> {
    await this.sessionService.deleteSession(sessionId);
  }

  static async cleanupStaleSessions(): Promise<void> {
    // Firestore scanning for cleanup is expensive, ignoring for now.
    // Stale sessions are handled by the SessionSignalingService on recreation attempt.
  }
}
