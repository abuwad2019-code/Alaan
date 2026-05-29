import { 
  doc, 
  setDoc, 
  onSnapshot, 
  deleteDoc, 
  getDoc, 
  updateDoc, 
  serverTimestamp 
} from 'firebase/firestore';
import { db } from './firebaseConfig';
import { DB_PATHS } from '../constants';
import { hashPagerCode, encryptString, decryptString } from '../utils/crypto';
import { handleFirestoreError, OperationType } from './firestoreErrorHandler';

export class PagerService {
  private listeners: Map<string, any> = new Map();

  private addListener(key: string, unsubscribe: any) {
    if (this.listeners.has(key)) {
      const oldUnsubscribe = this.listeners.get(key);
      if (typeof oldUnsubscribe === 'function') {
        try { oldUnsubscribe(); } catch (e) { console.error("PagerService: Error unsubscribing", e); }
      }
    }
    this.listeners.set(key, unsubscribe);
  }

  async registerPagerCode(myCode: string, deviceId: string): Promise<{ success: boolean, error?: string, suggestion?: string }> {
    const hashedCode = hashPagerCode(myCode);
    const userRef = doc(db, 'users', hashedCode);
    try {
      const snap = await getDoc(userRef);
      if (snap.exists()) {
          const data = snap.data();
          if (data.deviceId && data.deviceId !== deviceId) {
              // Code is taken by another device
              // Suggest a name: code + random 3 digits
              const suggestion = myCode + Math.floor(100 + Math.random() * 900);
              return { success: false, error: 'TAKEN', suggestion };
          }
      }

      await setDoc(userRef, {
          status: 'online',
          deviceId: deviceId,
          code: encryptString(myCode),
          lastSeen: serverTimestamp()
      }, { merge: true });
      return { success: true };
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `users/${hashedCode}`);
      return { success: false, error: 'FIREBASE_ERROR' };
    }
  }

  async unregisterPagerCode(myCode: string): Promise<void> {
    const hashedCode = hashPagerCode(myCode);
    const userRef = doc(db, 'users', hashedCode);
    try {
      await deleteDoc(userRef);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `users/${hashedCode}`);
    }
  }

  async setPagerBusy(myCode: string, isBusy: boolean): Promise<void> {
    const hashedCode = hashPagerCode(myCode);
    const userRef = doc(db, 'users', hashedCode);
    try {
      await updateDoc(userRef, {
          status: isBusy ? 'busy' : 'online',
          lastSeen: serverTimestamp()
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${hashedCode}`);
    }
  }

  async checkPagerStatus(targetCode: string): Promise<{ status: 'online' | 'offline' | 'busy' | 'not_found', hasToken: boolean, deviceId?: string, code?: string }> {
    const hashedCode = hashPagerCode(targetCode);
    const userRef = doc(db, 'users', hashedCode);
    try {
      const snapshot = await getDoc(userRef);
      if (!snapshot.exists()) return { status: 'not_found', hasToken: false };
      const data = snapshot.data();
      return { 
          status: data.status || 'offline',
          hasToken: !!data.fcmToken,
          deviceId: data.deviceId,
          code: data.code ? decryptString(data.code) : undefined
      };
    } catch (error) {
      // Don't throw if it's just a network error during check, return a safe state
      console.warn("PagerService: Error checking status", error);
      return { status: 'not_found', hasToken: false };
    }
  }

  async sendPagerRing(targetCode: string, senderId: string, sessionId?: string): Promise<void> {
    const hashedCode = hashPagerCode(targetCode);
    const pagerRef = doc(db, DB_PATHS.PAGERS, hashedCode);
    try {
      await setDoc(pagerRef, {
          status: 'ringing',
          senderId: encryptString(senderId),
          sessionId: sessionId || null,
          timestamp: Date.now()
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `${DB_PATHS.PAGERS}/${hashedCode}`);
    }
  }

  async stopPagerRing(targetCode: string): Promise<void> {
    const hashedCode = hashPagerCode(targetCode);
    const pagerRef = doc(db, DB_PATHS.PAGERS, hashedCode);
    try {
      await deleteDoc(pagerRef);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `${DB_PATHS.PAGERS}/${hashedCode}`);
    }
  }

  async getRingStatus(targetCode: string): Promise<string | null> {
    const hashedCode = hashPagerCode(targetCode);
    const pagerRef = doc(db, DB_PATHS.PAGERS, hashedCode);
    try {
      const snapshot = await getDoc(pagerRef);
      if (!snapshot.exists()) return null;
      return snapshot.data().status;
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, `${DB_PATHS.PAGERS}/${hashedCode}`);
      return null;
    }
  }

  async respondToPager(myCode: string, response: 'accepted' | 'rejected' | 'delivered'): Promise<void> {
    const hashedCode = hashPagerCode(myCode);
    const pagerRef = doc(db, DB_PATHS.PAGERS, hashedCode);
    try {
      await updateDoc(pagerRef, {
          status: response,
          timestamp: Date.now()
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `${DB_PATHS.PAGERS}/${hashedCode}`);
    }
  }

  onPagerStatusChange(targetCode: string, callback: (status: string | null) => void): void {
    const hashedCode = hashPagerCode(targetCode);
    const pagerRef = doc(db, DB_PATHS.PAGERS, hashedCode);
    
    const unsubscribe = onSnapshot(pagerRef, (snapshot) => {
        if (snapshot.exists()) {
            callback(snapshot.data().status);
        } else {
            callback(null);
        }
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, `${DB_PATHS.PAGERS}/${hashedCode}`);
    });

    this.addListener(hashedCode + '_pager', unsubscribe);
  }

  onIncomingPager(myCode: string, callback: (data: { status: string, senderId: string } | null) => void): void {
    const hashedCode = hashPagerCode(myCode);
    const pagerRef = doc(db, DB_PATHS.PAGERS, hashedCode);
    
    const unsubscribe = onSnapshot(pagerRef, (snapshot) => {
        if (snapshot.exists()) {
            const data = snapshot.data();
            callback({
                ...data,
                senderId: data.senderId ? decryptString(data.senderId) : 'مجهول'
            } as any);
        } else {
            callback(null);
        }
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, `${DB_PATHS.PAGERS}/${hashedCode}`);
    });

    this.addListener(hashedCode + '_incoming', unsubscribe);
  }

  cleanup(): void {
    this.listeners.forEach((unsubscribe) => {
        if (typeof unsubscribe === 'function') unsubscribe();
    });
    this.listeners.clear();
  }
}
