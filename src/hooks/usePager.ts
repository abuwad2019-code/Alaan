import { useRef, useCallback, useState, useEffect, useMemo } from 'react';
import { useSignaling } from './useSignaling';
import { TEXTS } from '../constants';
import { NotificationManager } from '../services/NotificationManager';
import { getDeviceId } from '../utils/device';
import { settingsService } from '../services/SettingsService';

// Define the interface for audio controls needed by the Pager
interface AudioControls {
    startAlarm: () => void;
    stopAlarm: () => void;
    startRingbackTone: () => void;
    stopRingbackTone: () => void;
    playPrompt: (type: 'invalid' | 'offline' | 'busy') => void;
    playRejectionTone: () => void;
}

export const usePager = (audio: AudioControls) => {
    const [incomingPagerAlert, setIncomingPagerAlert] = useState(false);
    const [myPagerCode, setMyPagerCode] = useState<string | null>(settingsService.get('pagerCode'));
    const [pagerMode, setPagerMode] = useState<string>(settingsService.get('pagerMode'));
    const { signaling } = useSignaling();
    
    // Refs for connection management
    const currentTargetCodeRef = useRef<string | null>(null);
    const myPagerCodeRef = useRef<string | null>(settingsService.get('pagerCode'));
    const incomingSessionIdRef = useRef<string | null>(null);
    const ringTimeoutRef = useRef<any>(null);
    const isSuppressedRef = useRef(false);
    const isInitializingRef = useRef(true);

    // Initial lock period to allow useNativeSignals to detect pending notification actions
    useEffect(() => {
        const timer = setTimeout(() => {
            isInitializingRef.current = false;
        }, 3000); // 3 seconds window for cold-start signaling to catch up
        return () => clearTimeout(timer);
    }, []);

    const suppressRinging = useCallback(() => {
        console.log("PAGER: Suppressing ringing UI for auto-accept");
        isSuppressedRef.current = true;
        // Reset after 10 seconds for cold start robustnes
        setTimeout(() => { isSuppressedRef.current = false; }, 10000);
    }, []);

    // Listen for pager code and mode changes in settings
    useEffect(() => {
        const handleSettingsChange = (e: Event) => {
            const customEvent = e as CustomEvent;
            if (customEvent.detail && customEvent.detail.key === 'pagerCode') {
                const code = customEvent.detail.value;
                setMyPagerCode(code);
                myPagerCodeRef.current = code;
            }
            if (customEvent.detail && customEvent.detail.key === 'pagerMode') {
                setPagerMode(customEvent.detail.value);
            }
        };
        window.addEventListener('app-settings-changed', handleSettingsChange);
        return () => window.removeEventListener('app-settings-changed', handleSettingsChange);
    }, []);

    const cleanupOutgoing = useCallback(() => {
        if (currentTargetCodeRef.current) {
            // Since usePager has its own SignalingManager instance, we can safely cleanup all listeners
            signaling.cleanup();
            currentTargetCodeRef.current = null;
        }
        if (ringTimeoutRef.current) {
            clearTimeout(ringTimeoutRef.current);
            ringTimeoutRef.current = null;
        }
    }, [signaling]);

    const cancelRing = useCallback(async () => {
        audio.stopRingbackTone();
        if (currentTargetCodeRef.current) {
            await signaling.stopPagerRing(currentTargetCodeRef.current);
            cleanupOutgoing();
        }
    }, [audio, signaling, cleanupOutgoing]);

    // --- OUTGOING: Calling a friend ---
    const sendRing = useCallback(async (code: string, sessionId: string, callbacks: any) => {
        try {
            // Sanitize code but allow Arabic characters and spaces
            const cleanCode = code.replace(/[^a-zA-Z0-9_\-\u0600-\u06FF\s]/g, '').trim();
            if (!cleanCode || cleanCode.length < 3) {
                throw new Error("الكود غير صحيح (يجب أن يكون 3 أحرف على الأقل)");
            }

            currentTargetCodeRef.current = cleanCode;
            const senderId = myPagerCode || ('user_' + Math.random().toString(36).substr(2, 9)); 
            
            // 0. Check Status
            const { status, hasToken } = await signaling.checkPagerStatus(cleanCode);
            if (status === 'not_found') {
                 audio.playPrompt('invalid');
                 throw new Error("الرمز غير صحيح");
            } else if (status === 'offline' && !hasToken) {
                 audio.playPrompt('offline');
                 throw new Error("المشترك خارج التغطية");
            } else if (status === 'busy') {
                 audio.playPrompt('busy');
                 // Send a missed call notification
                 await signaling.sendPagerRing(cleanCode, senderId, sessionId);
                 setTimeout(() => signaling.stopPagerRing(cleanCode), 2000); // Stop immediately so it doesn't ring long
                 throw new Error("المشترك مشغول");
            }

            // 1. Send Ring Request to Firebase
            await signaling.sendPagerRing(cleanCode, senderId, sessionId);
            
            // 2. Listen for response
            signaling.onPagerStatusChange(cleanCode, (status) => {
                console.log(`PAGER: Status for ${cleanCode} changed to ${status}`);
                if (status === 'ringing') {
                    // Just sent, waiting for delivery
                } else if (status === 'delivered') {
                    // Receiver has seen it, start ringback tone
                    audio.startRingbackTone();
                    callbacks.onConnected?.();
                } else if (status === 'accepted') {
                    audio.stopRingbackTone();
                    callbacks.onAck?.();
                    callbacks.onFailed?.(TEXTS.HOST.PAGER_DELIVERED);
                    cleanupOutgoing();
                } else if (status === 'rejected') {
                    audio.stopRingbackTone();
                    audio.playRejectionTone();
                    callbacks.onFailed?.(TEXTS.HOST.PAGER_BUSY);
                    cleanupOutgoing();
                } else if (status === null) {
                    // Entry removed (maybe by timeout or manual stop)
                    audio.stopRingbackTone();
                    cleanupOutgoing();
                }
            });

            // 3. Set Timeout (e.g., 30 seconds)
            if (ringTimeoutRef.current) clearTimeout(ringTimeoutRef.current);
            ringTimeoutRef.current = setTimeout(() => {
                audio.stopRingbackTone();
                callbacks.onFailed?.(TEXTS.ERRORS.PAGER_TIMEOUT);
                cancelRing();
            }, 30000);

        } catch (e: any) {
            console.error("PAGER: Failed to send ring", e);
            audio.stopRingbackTone();
            callbacks.onFailed?.(e.message || 'فشل الاتصال');
            cleanupOutgoing();
        }
    }, [audio, signaling, cleanupOutgoing, cancelRing]);

    // --- INCOMING: Listening for calls (Standby Mode) ---
    useEffect(() => {
        if (!myPagerCode || pagerMode === 'OFF' || pagerMode === 'OFFLINE') {
            console.log("PAGER: Disabling Firebase listener because mode is", pagerMode, "or no code set.");
            signaling.cleanup(); // Cancel listeners
            return;
        }

        console.log(`PAGER: Listening for calls on code: ${myPagerCode}`);

        // Register for Push Notifications (FCM) to receive calls when app is closed
        NotificationManager.registerPushNotifications(myPagerCode);

        // Register in Firebase with 10s timeout for local fallback
        getDeviceId().then(async (deviceId) => {
            const syncPromise = signaling.registerPagerCode(myPagerCode, deviceId);
            
            // Timeout for syncing to Firebase
            const timeoutPromise = new Promise((_, reject) => 
                setTimeout(() => reject(new Error('TIMEOUT')), 10000)
            );

            try {
                const result = await Promise.race([syncPromise, timeoutPromise]) as any;
                if (!result.success) {
                    if (result.error === 'TAKEN') {
                        console.warn(`PAGER: Code ${myPagerCode} is taken. Suggestion: ${result.suggestion}`);
                        // We could show a toast here if we had access to useAppContext
                        // For now, we just mark as unsynced
                        await settingsService.set('isPagerCodeSynced', false);
                    }
                } else {
                    console.log("PAGER: Registered successfully in Firebase");
                }
            } catch (e) {
                console.warn("PAGER: Firebase registration timed out or failed, using local mode");
                await settingsService.set('isPagerCodeSynced', false);
            }
        });

        // Periodic lastSeen update (every 15 minutes to save quota)
        const lastSeenInterval = setInterval(() => {
            signaling.setPagerBusy(myPagerCode, false); // This updates lastSeen
        }, 15 * 60 * 1000);

        // Listen to Firebase path
        signaling.onIncomingPager(myPagerCode, async (data: any) => {
            if (data && data.status === 'ringing') {
                // Critical check for auto-accept suppression OR initial startup lock
                if (isSuppressedRef.current || isInitializingRef.current) {
                    console.log("PAGER: Ringing detected but suppressed by auto-accept or initialization lock", { 
                        isSuppressed: isSuppressedRef.current, 
                        isInitializing: isInitializingRef.current 
                    });
                    
                    // If suppressed, still send delivered status so sender knows we exist
                    // but WE don't ring the internal UI
                    if (isSuppressedRef.current) {
                        try {
                            const currentStatus = await signaling.getRingStatus(myPagerCode);
                            if (currentStatus === 'ringing') {
                                await signaling.respondToPager(myPagerCode, 'delivered');
                            }
                        } catch (e) {}
                    }
                    return;
                }
                console.log("PAGER: Incoming ring detected!");
                incomingSessionIdRef.current = data.sessionId || null;
                
                setIncomingPagerAlert(true);
                audio.startAlarm();

                // Mark as delivered so sender knows we received it and started ringing
                // We do this after starting our own alarm to ensure sync
                // Small delay to ensure UI is rendered before sender hears ringback
                setTimeout(async () => {
                    const status = await signaling.getRingStatus(myPagerCode);
                    if (status === 'ringing') {
                        await signaling.respondToPager(myPagerCode, 'delivered');
                    }
                }, 800);

                // Trigger Local Notification
                if ('Notification' in window || (window as any).Capacitor?.isNativePlatform()) {

                }
            } else if (data && (data.status === 'accepted' || data.status === 'rejected')) {
                // We responded, stop the alarm locally
                setIncomingPagerAlert(false);
                audio.stopAlarm();
            } else if (!data) {
                // Ring stopped (cancelled by sender)
                setIncomingPagerAlert(false);
                audio.stopAlarm();
            }
        });

        return () => {
            // Cleanup listener when component unmounts or code changes
            signaling.cleanup();
            clearInterval(lastSeenInterval);
        };
    }, [audio, signaling, myPagerCode, pagerMode]);

    const respondToRing = useCallback(async (action: 'accept' | 'reject'): Promise<string | null> => {
        audio.stopAlarm();
        setIncomingPagerAlert(false);
        const code = myPagerCodeRef.current;
        const sessionId = incomingSessionIdRef.current;

        if (code) {
            if (action === 'accept') {
                await signaling.respondToPager(code, 'accepted');
            } else {
                await signaling.respondToPager(code, 'rejected');
            }
            
            // Clear the request after a short delay to allow sender to read it
            setTimeout(async () => {
                await signaling.stopPagerRing(code);
            }, 2000);
        }
        
        return action === 'accept' ? sessionId : null;
    }, [audio, signaling]);

    return useMemo(() => ({
        incomingPagerAlert,
        sendRing,
        cancelRing,
        respondToRing,
        suppressRinging,
        isSuppressed: isSuppressedRef.current,
        setIncomingPagerAlert,
        setIncomingSessionId: (id: string | null) => { incomingSessionIdRef.current = id; }
    }), [
        incomingPagerAlert,
        sendRing,
        cancelRing,
        respondToRing,
        suppressRinging,
        setIncomingPagerAlert
    ]);
};
