import { db, auth, masterDb } from './firebaseConfig';
import { 
  collection, 
  addDoc, 
  query, 
  orderBy, 
  limit, 
  onSnapshot, 
  updateDoc, 
  doc,
  serverTimestamp,
  setDoc,
  getDoc,
  deleteDoc,
  getDocs,
  writeBatch,
  initializeFirestore,
  getDocFromServer,
  terminate
} from 'firebase/firestore';
import { initializeApp, deleteApp, getApps } from 'firebase/app';
import { DB_PATHS } from '../constants';
import { UserFeedback, RemoteConfig, FirebaseConfigData } from '../types';

import CryptoJS from 'crypto-js';

const FEEDBACK_SECRET = 'alaan-feedback-v1-secure-key';

class AdminService {
  private static instance: AdminService;

  public static getInstance(): AdminService {
    if (!AdminService.instance) {
      AdminService.instance = new AdminService();
    }
    return AdminService.instance;
  }

  // --- Feedback ---
  async sendFeedback(userName: string, message: string) {
    try {
      const feedbackRef = collection(db, DB_PATHS.FEEDBACK);
      
      // Encrypt sensitive data before sending to Firebase
      const encryptedMessage = CryptoJS.AES.encrypt(message, FEEDBACK_SECRET).toString();
      const encryptedUserName = CryptoJS.AES.encrypt(userName, FEEDBACK_SECRET).toString();
      const encryptedDeviceInfo = CryptoJS.AES.encrypt(navigator.userAgent, FEEDBACK_SECRET).toString();
      
      await addDoc(feedbackRef, {
        userId: auth.currentUser?.uid || 'anonymous',
        userName: encryptedUserName,
        message: encryptedMessage,
        deviceInfo: encryptedDeviceInfo,
        isEncrypted: true,
        encryptionVersion: 2, // Version 2 encrypts userName and deviceInfo as well
        timestamp: Date.now(),
        status: 'new'
      });
    } catch (e) {
      console.error("Failed to send feedback", e);
      throw e;
    }
  }

  decryptMessage(encryptedMessage: string): string {
    if (!encryptedMessage) return '';
    try {
      const bytes = CryptoJS.AES.decrypt(encryptedMessage, FEEDBACK_SECRET);
      const originalText = bytes.toString(CryptoJS.enc.Utf8);
      return originalText || encryptedMessage;
    } catch (e) {
      console.error("Decryption failed", e);
      return encryptedMessage; // Return original if decryption fails
    }
  }

  onFeedbackReceived(callback: (feedback: UserFeedback[]) => void) {
    const feedbackRef = collection(db, DB_PATHS.FEEDBACK);
    const q = query(feedbackRef, orderBy('timestamp', 'desc'), limit(50));
    
    return onSnapshot(q, (snapshot) => {
      const feedback = snapshot.docs.map(doc => {
        const data = doc.data();
        const isV2 = data.encryptionVersion === 2;
        return {
          id: doc.id,
          ...data,
          // Decrypt based on encryption version
          userName: isV2 ? this.decryptMessage(data.userName) : data.userName,
          message: data.isEncrypted ? this.decryptMessage(data.message) : data.message,
          deviceInfo: isV2 ? this.decryptMessage(data.deviceInfo) : data.deviceInfo
        };
      }) as UserFeedback[];
      callback(feedback);
    });
  }

  async markFeedbackAsRead(id: string) {
    const docRef = doc(db, DB_PATHS.FEEDBACK, id);
    await updateDoc(docRef, { status: 'read' });
  }

  async clearStats() {
    try {
      const statsRef = collection(db, 'sessions_stats');
      const q = query(statsRef, limit(500));
      const snapshot = await getDocs(q);
      
      const batch = writeBatch(db);
      snapshot.docs.forEach(d => batch.delete(d.ref));

      // Also reset aggregates
      const aggregatesRef = collection(db, 'stats_aggregates');
      const aggSnapshot = await getDocs(aggregatesRef);
      aggSnapshot.docs.forEach(d => batch.delete(d.ref));
      
      await batch.commit();
    } catch (e) {
      console.error("Failed to clear stats:", e);
      throw e;
    }
  }

  // --- Remote Config ---
  onConfigChanged(callback: (config: any) => void) {
    const configRef = doc(db, DB_PATHS.ADMIN_CONFIG, 'global');
    return onSnapshot(configRef, (snapshot) => {
      if (snapshot.exists()) {
        callback(snapshot.data());
      } else {
        // Initialize default config if not exists
        const defaultConfig = {
          maintenanceMode: false,
          maintenanceMessage: 'التطبيق في وضع الصيانة حالياً، سنعود قريباً.',
          forceUpdate: false,
          minVersion: '1.0.0'
        };
        // Only attempt to set if we are an admin, or just don't set it automatically
        callback(defaultConfig);
      }
    });
  }

  async updateConfig(newConfig: any) {
    const configRef = doc(db, DB_PATHS.ADMIN_CONFIG, 'global');
    await updateDoc(configRef, newConfig);
  }

  // --- Admin Credentials ---
  async getAdminCredentials() {
    const credRef = doc(db, DB_PATHS.ADMIN_CONFIG, 'credentials');
    try {
      const snap = await getDoc(credRef);
      if (snap.exists()) {
        return snap.data();
      }
    } catch (e) {
      console.warn("Admin credentials read failed:", e);
    }
    // Default credentials if not set or not readable
    return {
      email: 'mushiralmahsani0@gmail.com',
      password: 'admin'
    };
  }

  async updateAdminCredentials(credentials: { email: string, password?: string }) {
    const credRef = doc(db, DB_PATHS.ADMIN_CONFIG, 'credentials');
    await setDoc(credRef, credentials, { merge: true });
  }

  // --- Dynamic Database Management ---
  onRemoteConfigsChanged(callback: (configs: RemoteConfig[]) => void) {
    const configsRef = collection(masterDb, 'remote_configs');
    const q = query(configsRef, orderBy('createdAt', 'desc'));
    return onSnapshot(q, (snapshot) => {
      const configs = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      })) as RemoteConfig[];
      callback(configs);
    }, (error) => {
      console.error("AdminService: onRemoteConfigsChanged error", error);
    });
  }

  async addRemoteConfig(name: string, config: FirebaseConfigData) {
    const configsRef = collection(masterDb, 'remote_configs');
    const id = Date.now().toString();
    await setDoc(doc(configsRef, id), {
      id,
      name,
      config,
      createdAt: Date.now()
    });
  }

  async deleteRemoteConfig(id: string) {
    await deleteDoc(doc(masterDb, 'remote_configs', id));
  }

  async testConnection(config: FirebaseConfigData): Promise<boolean> {
    const testAppName = `test-app-${Date.now()}`;
    let testApp;
    try {
      testApp = initializeApp(config, testAppName);
      const testDb = initializeFirestore(testApp, {
        experimentalForceLongPolling: true,
      }, config.firestoreDatabaseId || "(default)");
      
      // Try to fetch a non-existent doc to test connection
      // We use getDocFromServer to bypass cache
      await getDocFromServer(doc(testDb, 'test', 'connection'));
      return true;
    } catch (e) {
      console.error("Connection test failed:", e);
      return false;
    } finally {
      if (testApp) {
        try {
          await deleteApp(testApp);
        } catch (err) {
          console.warn("Failed to delete test app", err);
        }
      }
    }
  }

  async setActiveConfig(id: string | null) {
    const activeRef = doc(masterDb, 'admin_config', 'global');
    await setDoc(activeRef, { activeId: id }, { merge: true });
  }

  onActiveConfigChanged(callback: (activeId: string | null) => void) {
    const activeRef = doc(masterDb, 'admin_config', 'global');
    return onSnapshot(activeRef, (snapshot) => {
      if (snapshot.exists()) {
        callback(snapshot.data().activeId || null);
      } else {
        callback(null);
      }
    }, (error) => {
      console.error("AdminService: onActiveConfigChanged error", error);
    });
  }

}

export const adminService = AdminService.getInstance();
