import { PushNotifications, Token, PushNotificationSchema, ActionPerformed } from '@capacitor/push-notifications';
import { Capacitor } from '@capacitor/core';
import { doc, updateDoc } from 'firebase/firestore';
import { db } from './firebaseConfig';
import { hashPagerCode } from '../utils/crypto';
import CryptoJS from 'crypto-js';
import { settingsService } from './SettingsService';

// A static key for encrypting the FCM token so it's not stored in plain text.
// In a real production app, this should be handled more securely or via Security Rules.
const TOKEN_ENCRYPTION_KEY = "pager_secure_token_key_2026";

export class NotificationManager {
  /**
   * Request permissions and register for push notifications.
   * Saves the FCM token to the user's pager profile in Firebase.
   */
  private static listenersAdded = false;
  private static currentPagerCode: string | null = null;

  static async registerPushNotifications(myPagerCode: string): Promise<void> {
    this.currentPagerCode = myPagerCode;

    if (Capacitor.getPlatform() === 'web') {
      console.log('Push notifications are not supported on the web platform.');
      return;
    }

    // Check if we already have a token saved in settingsService
    const savedEncryptedToken = settingsService.get('fcmToken') as string | null;
    if (savedEncryptedToken) {
      try {
        // Decrypt the token from local storage before re-uploading
        const bytes = CryptoJS.AES.decrypt(savedEncryptedToken, TOKEN_ENCRYPTION_KEY);
        const decryptedToken = bytes.toString(CryptoJS.enc.Utf8);
        
        if (decryptedToken) {
          console.log('Using saved encrypted FCM token for new pager code');
          this.saveTokenToFirestore(myPagerCode, decryptedToken);
        }
      } catch (e) {
        console.error('Failed to decrypt saved FCM token', e);
      }
    }

    try {
      // Request permission to use push notifications
      let permStatus = await PushNotifications.checkPermissions();

      if (permStatus.receive === 'prompt') {
        permStatus = await PushNotifications.requestPermissions();
      }

      if (permStatus.receive !== 'granted') {
        console.warn('User denied push notification permission');
        return;
      }

      // Register with Apple / Google to receive push via APNS/FCM
      await PushNotifications.register();

      if (!this.listenersAdded) {
        this.listenersAdded = true;
        // On success, we should be able to receive notifications
        PushNotifications.addListener('registration', async (token: Token) => {
          console.log('Push registration success');
          // Save token locally ENCRYPTED so we can re-upload it if the pager code changes
          const encryptedToken = CryptoJS.AES.encrypt(token.value, TOKEN_ENCRYPTION_KEY).toString();
          await settingsService.set('fcmToken', encryptedToken);
          
          if (this.currentPagerCode) {
            this.saveTokenToFirestore(this.currentPagerCode, token.value);
          }
        });

        // Some issue with our setup and push will not work
        PushNotifications.addListener('registrationError', (error: any) => {
          console.error('Error on registration: ' + JSON.stringify(error));
        });

        // Show us the notification payload if the app is open on our device
        PushNotifications.addListener('pushNotificationReceived', (notification: PushNotificationSchema) => {
          console.log('Push received: ' + JSON.stringify(notification));
        });

        // Method called when tapping on a notification
        PushNotifications.addListener('pushNotificationActionPerformed', (notification: ActionPerformed) => {
          console.log('Push action performed: ' + JSON.stringify(notification));
          const data = notification.notification.data;
          if (data && data.type === 'incoming_pager') {
            const isAccepting = notification.actionId === 'tap' || notification.actionId === 'accept';
            const isRejecting = notification.actionId === 'reject';
            
            // Dispatch event for App.tsx to handle
            window.dispatchEvent(new CustomEvent('pager_native_signal', {
              detail: {
                data: data,
                ip: 'firebase',
                isAccepting: isAccepting,
                isRejecting: isRejecting
              }
            }));
          }
        });
      }

    } catch (error) {
      console.error('Error setting up push notifications:', error);
    }
  }

  private static async saveTokenToFirestore(pagerCode: string, token: string) {
    try {
      const hashedCode = hashPagerCode(pagerCode);
      const encryptedToken = CryptoJS.AES.encrypt(token, TOKEN_ENCRYPTION_KEY).toString();
      const userRef = doc(db, 'users', hashedCode);
      await updateDoc(userRef, {
          fcmToken: encryptedToken
      });
      console.log(`Saved encrypted FCM token for pager code: ${pagerCode} (hashed) to Firestore`);
    } catch (error) {
      console.error('Failed to save FCM token to Firestore:', error);
    }
  }
}
