import { 
  doc, 
  setDoc, 
  onSnapshot, 
  deleteDoc, 
  getDoc, 
  updateDoc, 
  collection, 
  query, 
  where,
  serverTimestamp,
  arrayUnion
} from 'firebase/firestore';
import { db } from './firebaseConfig';
import { DB_PATHS } from '../constants';
import { SessionStatus, SessionData } from '../types';
import { encryptData, decryptData } from '../utils/encryption';
import { handleFirestoreError, OperationType } from './firestoreErrorHandler';

export class SessionSignalingService {
  private sessionId: string | null = null;
  private sessionPassword: string | null = null;
  private processedRelayCount: number = 0;
  private listeners: Map<string, any> = new Map();

  private addListener(key: string, unsubscribe: any) {
    if (this.listeners.has(key)) {
      const oldUnsubscribe = this.listeners.get(key);
      if (typeof oldUnsubscribe === 'function') {
        try { oldUnsubscribe(); } catch (e) { console.error("SessionSignalingService: Error unsubscribing", e); }
      }
    }
    this.listeners.set(key, unsubscribe);
  }

  prepareSession(sessionId: string, password?: string): void {
    this.sessionId = sessionId;
    this.sessionPassword = password ? password.trim().toLowerCase() : null;
  }

  async initializeSession(sessionId: string, password?: string, hostName?: string): Promise<void> {
    console.log(`SessionSignalingService: Initializing session ${sessionId}`);
    const sessionRef = doc(db, DB_PATHS.SESSIONS, sessionId);
    try {
      console.log(`SessionSignalingService: Checking if session ${sessionId} exists...`);
      const snapshot = await getDoc(sessionRef);
      if (snapshot.exists()) {
          const data = snapshot.data();
          const lastActive = data.lastActive || 0;
          const now = Date.now();
          // If the session has been inactive for more than 2 minutes, allow overwriting it
          if (now - lastActive > 120000) {
              console.warn(`SessionSignalingService: Session ${sessionId} exists but is stale. Deleting and recreating...`);
              await deleteDoc(sessionRef);
          } else {
              console.warn(`SessionSignalingService: Session ${sessionId} already exists and is active.`);
              throw new Error("ID_TAKEN");
          }
      }

      this.sessionId = sessionId;
      this.sessionPassword = password ? password.trim().toLowerCase() : null;
      this.processedRelayCount = 0;
      
      console.log(`SessionSignalingService: Creating session document for ${sessionId} with status 'initializing'`);
      await setDoc(sessionRef, {
        status: 'initializing',
        createdAt: Date.now(),
        lastActive: Date.now(),
        hostName: hostName || null,
        relay: []
      });
      console.log(`SessionSignalingService: Session ${sessionId} initialized successfully.`);
    } catch (error) {
      console.error(`SessionSignalingService: Failed to initialize session ${sessionId}`, error);
      if (error instanceof Error && error.message === "ID_TAKEN") throw error;
      handleFirestoreError(error, OperationType.WRITE, `${DB_PATHS.SESSIONS}/${sessionId}`);
    }
  }

  async cancelDisconnectHandler(): Promise<void> {
    // Firestore doesn't have onDisconnect, we rely on manual cleanup and heartbeat
  }

  async setSessionOffer(
    sessionId: string, 
    offer: RTCSessionDescriptionInit, 
    publicKey?: string,
    identityPubKey?: string,
    identitySig?: string
  ): Promise<void> {
    const sessionRef = doc(db, DB_PATHS.SESSIONS, sessionId);
    const encryptedOffer = encryptData({ type: offer.type, sdp: offer.sdp }, this.sessionPassword);

    try {
      await updateDoc(sessionRef, {
        status: 'waiting',
        offer: encryptedOffer,
        hostPK: publicKey || null,
        hostIdentityPubKey: identityPubKey || null,
        hostIdentitySig: identitySig || null,
        createdAt: Date.now(),
        lastActive: Date.now(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `${DB_PATHS.SESSIONS}/${sessionId}`);
    }
  }

  async updateSessionOffer(sessionId: string, offer: RTCSessionDescriptionInit): Promise<void> {
    const sessionRef = doc(db, DB_PATHS.SESSIONS, sessionId);
    const encryptedOffer = encryptData({ type: offer.type, sdp: offer.sdp }, this.sessionPassword);
    
    try {
      await updateDoc(sessionRef, {
        offer: encryptedOffer,
        status: 'ice_restarting'
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `${DB_PATHS.SESSIONS}/${sessionId}`);
    }
  }

  async updateSessionAnswer(sessionId: string, answer: RTCSessionDescriptionInit): Promise<void> {
    const sessionRef = doc(db, DB_PATHS.SESSIONS, sessionId);
    const encryptedAnswer = encryptData({ type: answer.type, sdp: answer.sdp }, this.sessionPassword);
    
    try {
      const snapshot = await getDoc(sessionRef);
      const currentStatus = snapshot.exists() ? snapshot.data().status : null;

      const updates: any = {
        answer: encryptedAnswer,
      };

      if (currentStatus === 'ice_restarting') {
        updates.status = 'connected';
      }

      await updateDoc(sessionRef, updates);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `${DB_PATHS.SESSIONS}/${sessionId}`);
    }
  }

  async updateStatus(status: SessionStatus): Promise<void> {
    if (!this.sessionId) return;
    const sessionRef = doc(db, DB_PATHS.SESSIONS, this.sessionId);
    try {
      await updateDoc(sessionRef, { status });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `${DB_PATHS.SESSIONS}/${this.sessionId}`);
    }
  }

  async updateLastActive(): Promise<void> {
    if (!this.sessionId) return;
    const sessionRef = doc(db, DB_PATHS.SESSIONS, this.sessionId);
    try {
      await updateDoc(sessionRef, {
        lastActive: Date.now()
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `${DB_PATHS.SESSIONS}/${this.sessionId}`);
    }
  }

  async clearCandidates(): Promise<void> {
    if (!this.sessionId) return;
    const sessionRef = doc(db, DB_PATHS.SESSIONS, this.sessionId);
    try {
      await updateDoc(sessionRef, {
          hostCandidates: null,
          guestCandidates: null
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `${DB_PATHS.SESSIONS}/${this.sessionId}`);
    }
  }

  async resetSession(): Promise<void> {
    if (!this.sessionId) return;
    const sessionRef = doc(db, DB_PATHS.SESSIONS, this.sessionId);
    try {
      await updateDoc(sessionRef, {
        offer: null,
        answer: null,
        hostCandidates: null,
        guestCandidates: null,
        status: 'waiting'
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `${DB_PATHS.SESSIONS}/${this.sessionId}`);
    }
  }

  async resetSessionForNewGuest(): Promise<void> {
    if (!this.sessionId) return;
    const sessionRef = doc(db, DB_PATHS.SESSIONS, this.sessionId);
    const updates: any = {
      answer: null,
      hostCandidates: null,
      guestCandidates: null,
      relay: null
    };
    try {
      await updateDoc(sessionRef, updates);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `${DB_PATHS.SESSIONS}/${this.sessionId}`);
    }
  }

  async withdrawJoinRequest(sessionId: string): Promise<void> {
    const sessionRef = doc(db, DB_PATHS.SESSIONS, sessionId);
    try {
      // Instead of just resetting, we delete the session entirely as per user request
      // This ensures that if either party leaves, the session is cleaned up.
      await deleteDoc(sessionRef);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `${DB_PATHS.SESSIONS}/${sessionId}`);
    }
  }

  async checkSessionExists(sessionId: string): Promise<boolean> {
    const sessionRef = doc(db, DB_PATHS.SESSIONS, sessionId);
    try {
      const snapshot = await getDoc(sessionRef);
      return snapshot.exists();
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, `${DB_PATHS.SESSIONS}/${sessionId}`);
      return false;
    }
  }

  async getSessionData(sessionId: string, password?: string): Promise<SessionData | null> {
    console.log(`SessionSignalingService: Fetching session data for ${sessionId}`);
    this.sessionPassword = password ? password.trim().toLowerCase() : null;
    const sessionRef = doc(db, DB_PATHS.SESSIONS, sessionId);
    
    let attempts = 0;
    const maxAttempts = 5;
    const delay = 1000;

    while (attempts < maxAttempts) {
        try {
            console.log(`SessionSignalingService: getSessionData attempt ${attempts + 1}/${maxAttempts}`);
            const snapshot = await getDoc(sessionRef);
            
            if (snapshot.exists()) {
                const data = snapshot.data() as SessionData;
                console.log(`SessionSignalingService: Session ${sessionId} found, status: ${data.status}`);
                
                if (data.status === 'connected' || data.status === 'joined' || data.status === 'handshaking') {
                     if (attempts < maxAttempts - 1) {
                         console.log(`SessionSignalingService: Session busy, retrying in ${delay}ms...`);
                         await new Promise(resolve => setTimeout(resolve, delay));
                         attempts++;
                         continue;
                     }
                     throw new Error("الجلسة مشغولة حالياً (طرفين فقط).");
                }

                if (!data.offer || data.status === 'initializing' || data.status === 'resetting' || data.status === 'rejected') {
                    console.log(`SessionSignalingService: Session not ready (status: ${data.status}), retrying in ${delay}ms...`);
                    await new Promise(resolve => setTimeout(resolve, delay));
                    attempts++;
                    continue;
                }

                if (data.offer && typeof data.offer === 'string') {
                    const decryptedOffer = decryptData(data.offer, this.sessionPassword);
                    if (decryptedOffer) {
                        data.offer = decryptedOffer;
                    } else {
                        throw new Error("كلمة المرور غير صحيحة أو البيانات تالفة");
                    }
                }
                return data;
            } else {
                console.log(`SessionSignalingService: Session ${sessionId} not found.`);
            }
        } catch (error) {
            console.error(`SessionSignalingService: Error in getSessionData attempt ${attempts + 1}`, error);
            if (error instanceof Error && (error.message.includes("مشغولة") || error.message.includes("كلمة المرور"))) throw error;
            handleFirestoreError(error, OperationType.GET, `${DB_PATHS.SESSIONS}/${sessionId}`);
        }
        attempts++;
        if (attempts < maxAttempts) {
            console.log(`SessionSignalingService: Retrying getSessionData in ${delay}ms...`);
            await new Promise(resolve => setTimeout(resolve, delay));
        }
    }
    console.warn(`SessionSignalingService: Failed to get session data for ${sessionId} after ${maxAttempts} attempts.`);
    return null;
  }

  async joinSession(
    sessionId: string, 
    answer: RTCSessionDescriptionInit, 
    publicKey?: string, 
    guestName?: string,
    identityPubKey?: string,
    identitySig?: string
  ): Promise<void> {
    this.sessionId = sessionId;
    const sessionRef = doc(db, DB_PATHS.SESSIONS, sessionId);
    const encryptedAnswer = encryptData({ type: answer.type, sdp: answer.sdp }, this.sessionPassword);

    try {
      await updateDoc(sessionRef, {
        answer: encryptedAnswer,
        guestPK: publicKey || null,
        guestName: guestName || null,
        guestIdentityPubKey: identityPubKey || null,
        guestIdentitySig: identitySig || null,
        status: 'handshaking'
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `${DB_PATHS.SESSIONS}/${sessionId}`);
    }
  }

  async sendCandidate(role: 'host' | 'guest', candidate: RTCIceCandidate): Promise<void> {
    if (!this.sessionId) return;
    const field = role === 'host' ? 'hostCandidates' : 'guestCandidates';
    const sessionRef = doc(db, DB_PATHS.SESSIONS, this.sessionId);
    const encryptedCandidate = encryptData(candidate.toJSON(), this.sessionPassword);
    try {
      await updateDoc(sessionRef, {
        [field]: arrayUnion(encryptedCandidate)
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `${DB_PATHS.SESSIONS}/${this.sessionId}`);
    }
  }

  async sendRelayMessage(sessionId: string, message: any): Promise<void> {
    const sessionRef = doc(db, DB_PATHS.SESSIONS, sessionId);
    const encryptedMessage = encryptData(message, this.sessionPassword);
    try {
      await updateDoc(sessionRef, {
        relay: arrayUnion(encryptedMessage)
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `${DB_PATHS.SESSIONS}/${sessionId}`);
    }
  }

  onRelayMessage(sessionId: string, role: 'host' | 'guest', callback: (message: any) => void): void {
    const sessionRef = doc(db, DB_PATHS.SESSIONS, sessionId);
    this.processedRelayCount = 0;
    const unsubscribe = onSnapshot(sessionRef, (snapshot) => {
      if (snapshot.exists()) {
        const data = snapshot.data();
        if (data.relay && Array.isArray(data.relay)) {
          for (let i = this.processedRelayCount; i < data.relay.length; i++) {
            const val = data.relay[i];
            try {
              const message = typeof val === 'string' ? decryptData(val, this.sessionPassword) : val;
              if (message && message.sender !== role) {
                callback(message);
              }
            } catch (e) {
              console.error("SessionSignalingService: Error processing relay message", e);
            }
          }
          this.processedRelayCount = data.relay.length;
        }
      }
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, `${DB_PATHS.SESSIONS}/${sessionId}`);
    });
    this.addListener(sessionId + '_relay', unsubscribe);
  }

  onStatusChange(callback: (status: SessionStatus | null) => void): void {
    if (!this.sessionId) return;
    const sessionRef = doc(db, DB_PATHS.SESSIONS, this.sessionId);
    const unsubscribe = onSnapshot(sessionRef, (snapshot) => {
      if (snapshot.exists()) {
        const data = snapshot.data();
        callback(data.status);
      } else {
        callback(null);
      }
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, `${DB_PATHS.SESSIONS}/${this.sessionId}`);
    });
    this.addListener(this.sessionId + '_status', unsubscribe);
  }

  onSessionUpdate(callback: (data: SessionData) => void): void {
    if (!this.sessionId) return;
    const sessionRef = doc(db, DB_PATHS.SESSIONS, this.sessionId);
    const unsubscribe = onSnapshot(sessionRef, (snapshot) => {
      if (snapshot.exists()) {
        callback(snapshot.data() as SessionData);
      }
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, `${DB_PATHS.SESSIONS}/${this.sessionId}`);
    });
    this.addListener(this.sessionId + '_update', unsubscribe);
  }

  onOffer(callback: (offer: RTCSessionDescriptionInit) => void): void {
    if (!this.sessionId) return;
    const sessionRef = doc(db, DB_PATHS.SESSIONS, this.sessionId);
    const unsubscribe = onSnapshot(sessionRef, (snapshot) => {
      if (snapshot.exists()) {
        const val = snapshot.data().offer;
        if (val) {
          const offer = typeof val === 'string' ? decryptData(val, this.sessionPassword) : val;
          if (offer) callback(offer);
        }
      }
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, `${DB_PATHS.SESSIONS}/${this.sessionId}`);
    });
    this.addListener(this.sessionId + '_offer', unsubscribe);
  }

  onPK(role: 'host' | 'guest', callback: (pk: string) => void): void {
    if (!this.sessionId) return;
    const targetField = role === 'host' ? 'guestPK' : 'hostPK';
    const sessionRef = doc(db, DB_PATHS.SESSIONS, this.sessionId);
    const unsubscribe = onSnapshot(sessionRef, (snapshot) => {
      if (snapshot.exists()) {
        const pk = snapshot.data()[targetField];
        if (pk) callback(pk);
      }
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, `${DB_PATHS.SESSIONS}/${this.sessionId}`);
    });
    this.addListener(this.sessionId + '_pk', unsubscribe);
  }

  onAnswer(callback: (answer: RTCSessionDescriptionInit) => void): void {
    if (!this.sessionId) return;
    const sessionRef = doc(db, DB_PATHS.SESSIONS, this.sessionId);
    const unsubscribe = onSnapshot(sessionRef, (snapshot) => {
      if (snapshot.exists()) {
        const val = snapshot.data().answer;
        if (val) {
          const answer = typeof val === 'string' ? decryptData(val, this.sessionPassword) : val;
          if (answer && typeof answer === 'object' && answer.sdp) callback(answer);
        }
      }
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, `${DB_PATHS.SESSIONS}/${this.sessionId}`);
    });
    this.addListener(this.sessionId + '_answer', unsubscribe);
  }

  onCandidates(role: 'host' | 'guest', callback: (candidate: RTCIceCandidateInit) => void): void {
    if (!this.sessionId) return;
    const targetField = role === 'host' ? 'guestCandidates' : 'hostCandidates';
    const sessionRef = doc(db, DB_PATHS.SESSIONS, this.sessionId);
    
    let processedCount = 0;
    const unsubscribe = onSnapshot(sessionRef, (snapshot) => {
      if (snapshot.exists()) {
        const candidates = snapshot.data()[targetField];
        if (candidates && Array.isArray(candidates)) {
          for (let i = processedCount; i < candidates.length; i++) {
            const val = candidates[i];
            const candidate = typeof val === 'string' ? decryptData(val, this.sessionPassword) : val;
            if (candidate && typeof candidate === 'object') callback(candidate);
          }
          processedCount = candidates.length;
        }
      }
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, `${DB_PATHS.SESSIONS}/${this.sessionId}`);
    });
    this.addListener(this.sessionId + '_candidates', unsubscribe);
  }

  async deleteSession(sessionId?: string): Promise<void> {
      const targetId = sessionId || this.sessionId;
      if (targetId) {
          const sessionRef = doc(db, DB_PATHS.SESSIONS, targetId);
          try {
            await deleteDoc(sessionRef);
          } catch (error) {
            handleFirestoreError(error, OperationType.DELETE, `${DB_PATHS.SESSIONS}/${targetId}`);
          }
      }
  }

  cleanup(): void {
    this.listeners.forEach((unsubscribe) => {
        if (typeof unsubscribe === 'function') unsubscribe();
    });
    this.listeners.clear();
    this.sessionId = null;
    this.sessionPassword = null;
  }
}
