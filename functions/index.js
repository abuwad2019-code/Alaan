const functions = require('firebase-functions');
const admin = require('firebase-admin');
const CryptoJS = require('crypto-js');

admin.initializeApp();

const TOKEN_ENCRYPTION_KEY = "pager_secure_token_key_2026";

exports.sendPagerNotification = functions.database.ref('/pagers/{pagerCode}')
    .onCreate(async (snapshot, context) => {
        const pagerCode = context.params.pagerCode;
        const pagerData = snapshot.val();

        if (pagerData.status !== 'ringing') {
            return null;
        }

        const senderId = pagerData.senderId;

        try {
            // Get the user's FCM token
            const userRef = admin.database().ref(`/users/${pagerCode}`);
            const userSnapshot = await userRef.once('value');
            const userData = userSnapshot.val();

            if (!userData || !userData.fcmToken) {
                console.log(`No FCM token found for pager code: ${pagerCode}`);
                return null;
            }

            // Decrypt the token
            const bytes = CryptoJS.AES.decrypt(userData.fcmToken, TOKEN_ENCRYPTION_KEY);
            const decryptedToken = bytes.toString(CryptoJS.enc.Utf8);

            if (!decryptedToken) {
                console.error(`Failed to decrypt FCM token for pager code: ${pagerCode}`);
                return null;
            }

            // Send Push Notification
            const payload = {
                notification: {
                    title: 'نداء جديد',
                    body: `لديك نداء جديد من ${senderId}`,
                    sound: 'default',
                },
                data: {
                    pagerCode: pagerCode,
                    senderId: senderId,
                    sessionId: pagerData.sessionId || '',
                    type: 'incoming_pager'
                }
            };

            const response = await admin.messaging().sendToDevice(decryptedToken, payload);
            console.log('Successfully sent message:', response);

            return null;
        } catch (error) {
            console.error('Error sending push notification:', error);
            return null;
        }
    });
