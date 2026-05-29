import { useCallback, useRef, useEffect } from 'react';
import { Network } from '@capacitor/network';
import { generatePeerId } from '../../services/sessionService';
import { TEXTS } from '../../constants';
import { WebRTCManager } from '../../services/WebRTCManager';
import { keyExchangeService } from '../../services/KeyExchangeService';
import { deviceIdentityService } from '../../services/DeviceIdentityService';

import { statsService } from '../../services/StatsService';
import { settingsService } from '../../services/SettingsService';

interface UseSessionHostProps {
    cleanup: (deleteFromFirebase?: boolean, keepError?: boolean) => void;
    setupWebRTC: (role: 'host' | 'guest', rtcOverride?: WebRTCManager, initialOfferSdp?: string) => void;
    signaling: any;
    initWebRTC: (role: 'host' | 'guest') => void;
    cleanupWebRTC: () => void;
    dispatch: React.Dispatch<any>;
    appStateRef: React.MutableRefObject<string>;
    webrtcRef: React.MutableRefObject<any>;
    sessionIdRef: React.MutableRefObject<string | null>;
    roleRef: React.MutableRefObject<'host' | 'guest' | null>;
    isGuestJoiningRef: React.MutableRefObject<boolean>;
    isHandshakeCompleteRef: React.MutableRefObject<boolean>;
    pendingAnswerRef: React.MutableRefObject<RTCSessionDescriptionInit | null>;
    isResettingRef: React.MutableRefObject<boolean>;
    stream: MediaStream | null;
    updateStream: (stream: MediaStream) => Promise<void>;
    checkActiveState: () => void;
    onUnlockAudio: () => Promise<void>;
    onGuestCancelled?: () => void;
}

export const useSessionHost = ({
    cleanup,
    setupWebRTC,
    signaling,
    initWebRTC,
    cleanupWebRTC,
    dispatch,
    appStateRef,
    webrtcRef,
    sessionIdRef,
    roleRef,
    isGuestJoiningRef,
    isHandshakeCompleteRef,
    pendingAnswerRef,
    isResettingRef,
    stream,
    updateStream,
    checkActiveState,
    onUnlockAudio,
    onGuestCancelled
}: UseSessionHostProps) => {
    const pollIntervalRef = useRef<NodeJS.Timeout | null>(null);
    const sessionTimeoutRef = useRef<NodeJS.Timeout | null>(null);
    const passwordRef = useRef<string>('');

    const verifyGuestIdentityAndDispatch = useCallback(async (data: any) => {
        if (!sessionIdRef.current || !data) return;
        
        if (data.guestIdentityPubKey && data.guestIdentitySig && data.guestPK) {
            console.log("HOST: Verifying guest pre-signature...");
            const expectedMessage = `${sessionIdRef.current}:${data.guestPK}`;
            const isValid = await deviceIdentityService.verifyMessage(
                expectedMessage,
                data.guestIdentitySig,
                data.guestIdentityPubKey
            );
            
            if (isValid) {
                const status = await deviceIdentityService.verifyAndRecordPeerIdentity(
                    data.guestName || "Guest",
                    data.guestIdentityPubKey
                );
                console.log(`HOST: Guest signature verified. Identity Trust: ${status}`);
                dispatch({ 
                    type: 'UPDATE_PEER_SIGNAL', 
                    payload: { 
                        identityStatus: status 
                    } 
                });
            } else {
                console.error("HOST: Guest signature verification FAILED!");
                dispatch({ 
                    type: 'UPDATE_PEER_SIGNAL', 
                    payload: { 
                        identityStatus: 'untrusted_key_changed' 
                    } 
                });
            }
        } else {
            console.warn("HOST: Missing identity parameters on guest signaling document.");
            dispatch({ 
                type: 'UPDATE_PEER_SIGNAL', 
                payload: { 
                    identityStatus: 'pending' 
                } 
            });
        }
    }, [dispatch, sessionIdRef]);
    
    const startSessionTimeout = useCallback(() => {
        if (sessionTimeoutRef.current) clearTimeout(sessionTimeoutRef.current);
        sessionTimeoutRef.current = setTimeout(() => {
            if (appStateRef.current === 'waiting_for_guest') {
                console.log("HOST: Session timed out (no guest joined). Deleting session.");
                dispatch({ type: 'SET_ERROR', payload: "انتهت صلاحية الجلسة لعدم انضمام أي شخص." });
                cleanup(true, true);
            }
        }, 5 * 60 * 1000);
    }, [cleanup, dispatch, appStateRef]);

    // Cleanup on unmount
    useEffect(() => {
        return () => {
            if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
            if (sessionTimeoutRef.current) clearTimeout(sessionTimeoutRef.current);
        };
    }, []);

    const resetHostForNewGuest = useCallback(async () => {
        if (roleRef.current !== 'host' || !sessionIdRef.current || isResettingRef.current) return;
        
        console.log("HOST: Resetting session for new guest...");
        isResettingRef.current = true;
        
            // Reset flags
            isGuestJoiningRef.current = false;
            isHandshakeCompleteRef.current = false;
            pendingAnswerRef.current = null;
            keyExchangeService.reset();

        // Cleanup WebRTC and re-init
        cleanupWebRTC();
        initWebRTC('host');
        const rtc = webrtcRef.current;
        setupWebRTC('host', rtc);
        
        // Re-attach existing media tracks to the new PeerConnection
        if (stream) {
            await updateStream(stream);
        }
        
        try {
            if (sessionIdRef.current) {
                // Set status to 'resetting' to signal to guests that we are busy re-initializing
                await signaling.updateStatus('resetting');
                
                // Clear stale signaling data BEFORE creating the new offer to avoid race condition with ICE candidates
                await signaling.resetSessionForNewGuest();
                
                const publicKey = await keyExchangeService.generateKeyPair();
                const offer = await rtc.createOffer();
                
                const identityPubKey = await deviceIdentityService.getMyPublicKeyB64();
                const identitySig = await deviceIdentityService.signMessage(`${sessionIdRef.current}:${publicKey}`);
                
                // Set new offer with identity proof
                await signaling.setSessionOffer(sessionIdRef.current, offer, publicKey, identityPubKey, identitySig);
                
                // Set status back to 'waiting' so new guests can join
                await signaling.updateStatus('waiting');
                
                console.log("HOST: New offer uploaded. Ready for next guest.");
            }
        } catch (e) {
            console.error("HOST: Failed to reset host session", e);
        }

        dispatch({ type: 'SET_APP_STATE', payload: 'waiting_for_guest' });
        dispatch({ type: 'SET_REMOTE_PEER', payload: null });
        isResettingRef.current = false;
        
        // Restart the session timeout
        startSessionTimeout();
    }, [initWebRTC, setupWebRTC, signaling, dispatch, webrtcRef, roleRef, sessionIdRef, isResettingRef, isGuestJoiningRef, isHandshakeCompleteRef, pendingAnswerRef, stream, updateStream, startSessionTimeout]);

    const startHosting = useCallback(async (password: string, initialStream?: MediaStream) => {
        cleanup();
        const attemptId = Date.now(); // Simple attempt ID
        // In the original hook, this was joinAttemptIdRef.current
        // We'll pass it back or manage it here if needed.
        
        try {
            // Early network check
            const netStatus = await Network.getStatus();
            if (!netStatus.connected) {
                throw new Error(TEXTS.ERRORS.NO_NET);
            }

            console.log(`HOST: Starting hosting with password: ${password}. Initial Stream: ${initialStream ? 'Provided' : 'Missing'}`);
            const sessionId = await generatePeerId(password);
            
            console.log(`HOST: Initializing session ${sessionId}...`);
            signaling.prepareSession(sessionId, password);
            
            const hostName = settingsService.get('offlineUserName') || settingsService.get('pagerCode') || 'Host';
            
            // Add a timeout for session initialization
            const initTimeout = new Promise((_, reject) => 
                setTimeout(() => reject(new Error("انتهت مهلة الاتصال بالخادم. يرجى المحاولة مرة أخرى.")), 30000)
            );
            
            await Promise.race([signaling.initializeSession(sessionId, password, hostName), initTimeout]);
            console.log(`HOST: Session ${sessionId} initialized successfully.`);

            // ONLY set these refs AFTER successful initialization to avoid deleting existing sessions on failure
            sessionIdRef.current = sessionId;
            roleRef.current = 'host';
            passwordRef.current = password;
            dispatch({ type: 'SET_PASSWORD', payload: password });

            initWebRTC('host');
            const rtc = webrtcRef.current; 
            setupWebRTC('host', rtc);

            const publicKey = await keyExchangeService.generateKeyPair();
            const offer = await rtc.createOffer();
            
            const identityPubKey = await deviceIdentityService.getMyPublicKeyB64();
            const identitySig = await deviceIdentityService.signMessage(`${sessionId}:${publicKey}`);
            
            await signaling.setSessionOffer(sessionId, offer, publicKey, identityPubKey, identitySig);

            // Use a local variable to prevent race condition if reset occurs
            const currentKeyPair = publicKey;

            signaling.onPK('host', async (guestPK: string) => {
                if (!roleRef.current || isResettingRef.current) {
                    console.log("HOST: Ignoring PK signal (session reset or ended)");
                    return;
                }
                console.log("HOST: Received Guest Public Key. Deriving shared secret...");
                try {
                    await keyExchangeService.deriveSharedKey(guestPK);
                } catch (err) {
                    console.error("HOST: Key derivation error", err);
                }
            });
            
            dispatch({ type: 'SET_APP_STATE', payload: 'waiting_for_guest' });
            
            // Listen for session updates to get guest name
            signaling.onSessionUpdate((data: any) => {
                if (data.guestName) {
                    dispatch({ type: 'UPDATE_PEER_SIGNAL', payload: { name: data.guestName } });
                }
            });
            
            // Start the session timeout
            startSessionTimeout();

            signaling.onStatusChange((newStatus: string | null) => {
                if (!roleRef.current) return; // Ignore events if we've already cleaned up
                
                console.log(`HOST: Status changed to: [${newStatus}] (Current AppState: ${appStateRef.current})`);
                
                // Clear the timeout if a guest starts joining
                if (newStatus === 'handshaking' || newStatus === 'connected' || newStatus === 'joined') {
                    console.log("HOST: Guest activity detected. Clearing session timeout.");
                    if (sessionTimeoutRef.current) {
                        clearTimeout(sessionTimeoutRef.current);
                        sessionTimeoutRef.current = null;
                    }
                }
                
                if (!newStatus) {
                    console.log("HOST: Session deleted by Guest (or ended).");
                    dispatch({ type: 'SET_ERROR', payload: TEXTS.SESSION.SESSION_ENDED });
                    cleanup(false, true);
                    return;
                }

                if (newStatus === 'ended') {
                     console.log("HOST: Session ended by Guest.");
                     dispatch({ type: 'SET_ERROR', payload: TEXTS.SESSION.SESSION_ENDED });
                     cleanup(false, true);
                     return;
                }

                if (newStatus === 'waiting') {
                    if (isResettingRef.current) {
                        console.log("HOST: Ignoring 'waiting' status because we are currently resetting.");
                        return;
                    }

                    // Guest withdrew their request or session was reset
                    // We reset if we were expecting a guest or in a call
                    const shouldReset = isGuestJoiningRef.current;

                    if (shouldReset) {
                        console.log(`HOST: Session reset detected (status: waiting). Resetting host...`);
                        if (appStateRef.current === 'incoming_call' || appStateRef.current === 'connecting_p2p') {
                            onGuestCancelled?.();
                        }
                        resetHostForNewGuest();
                    }
                }
                
                if (newStatus === 'handshaking') {
                    console.log("HOST: Guest is handshaking. Checking state:", appStateRef.current);
                    if (appStateRef.current === 'waiting_for_guest') {
                        dispatch({ type: 'SET_REMOTE_PEER', payload: { id: 'guest', isMicOn: false, isCamOn: false, quality: 'Good', identityStatus: 'pending' } });
                        isGuestJoiningRef.current = true;
                        // Show the accept/reject screen immediately when guest starts handshaking
                        dispatch({ type: 'SET_APP_STATE', payload: 'incoming_call' });
                        
                        // Async verification of guest identity using the pre-signature
                        (async () => {
                            if (sessionIdRef.current) {
                                try {
                                    const data = await signaling.getSessionData(sessionIdRef.current, passwordRef.current);
                                    if (data) {
                                        await verifyGuestIdentityAndDispatch(data);
                                    }
                                } catch (e) {
                                    console.error("HOST: Error verifying guest on status change", e);
                                }
                            }
                        })();
                    }
                }

                if (newStatus === 'ice_restarting') {
                    console.log("HOST: Guest is processing ICE Restart.");
                    dispatch({ type: 'SET_RECONNECTING', payload: true });
                }

                if (newStatus === 'joined') {
                     console.log("HOST: Guest is fully JOINED (P2P Ready). Transitioning to incoming_call.");
                     if (appStateRef.current === 'waiting_for_guest') {
                         dispatch({ type: 'SET_APP_STATE', payload: 'incoming_call' });
                     } else {
                         console.log("HOST: Guest joined but state was not waiting_for_guest:", appStateRef.current);
                     }
                }
            });

            // Fallback: Active Polling
            if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
            pollIntervalRef.current = setInterval(async () => {
                if (appStateRef.current === 'waiting_for_guest' && sessionIdRef.current) {
                    const data = await signaling.getSessionData(sessionIdRef.current, password);
                    if (data) {
                        if (data.status === 'handshaking') {
                             console.log("HOST: Guest is handshaking (Polling).");
                             dispatch({ type: 'SET_REMOTE_PEER', payload: { id: 'guest', isMicOn: false, isCamOn: false, quality: 'Good', identityStatus: 'pending' } });
                             isGuestJoiningRef.current = true;
                             dispatch({ type: 'SET_APP_STATE', payload: 'incoming_call' });
                             await verifyGuestIdentityAndDispatch(data);
                        } else if (data.status === 'joined') {
                            console.log("HOST: Guest is JOINED (Polling). Force update.");
                            dispatch({ type: 'SET_APP_STATE', payload: 'incoming_call' });
                            await verifyGuestIdentityAndDispatch(data);
                            if (pollIntervalRef.current) {
                                clearInterval(pollIntervalRef.current);
                                pollIntervalRef.current = null;
                            }
                        }
                    }
                } else {
                    if (pollIntervalRef.current) {
                        clearInterval(pollIntervalRef.current);
                        pollIntervalRef.current = null;
                    }
                }
            }, 2000);

        } catch (e: any) {
            console.error("HOST: Start failed", e);
            dispatch({ type: 'SET_ERROR', payload: e.message || "فشل بدء الجلسة" });
            cleanup(true, true);
            throw e;
        }
    }, [cleanup, setupWebRTC, signaling, initWebRTC, dispatch, appStateRef, webrtcRef, sessionIdRef, roleRef, isGuestJoiningRef, resetHostForNewGuest]);

    const acceptIncoming = useCallback(async (initialStream?: MediaStream) => {
        if (sessionIdRef.current && appStateRef.current === 'incoming_call') {
            console.log("HOST: Accepting incoming call (UI Transition)...");
            
            if (initialStream) {
                console.log("HOST: Injecting media tracks...");
                await updateStream(initialStream);
            }

            await signaling.updateStatus('connected');
            
            // Record session for stats
            statsService.recordSession('host');

            if (isHandshakeCompleteRef.current) {
                console.log("HOST: Handshake already complete. Transitioning to ACTIVE immediately.");
                dispatch({ type: 'SET_APP_STATE', payload: 'active' });
                onUnlockAudio();
                signaling.cancelDisconnectHandler();
            } else {
                console.log("HOST: Connection ready but handshake pending. Waiting for PONG...");
                dispatch({ type: 'SET_APP_STATE', payload: 'connecting_p2p' });
                checkActiveState();
            }
        }
    }, [updateStream, checkActiveState, onUnlockAudio, signaling, dispatch, appStateRef, sessionIdRef, isHandshakeCompleteRef]);

    const rejectIncoming = useCallback(async () => {
        if (sessionIdRef.current && !isResettingRef.current) {
            console.log("HOST: Rejecting incoming peer...");
            
            // 1. Tell guest they are rejected
            await signaling.updateStatus('rejected');

            // 2. Clear joining flag immediately to prevent onStatusChange from triggering a reset
            isGuestJoiningRef.current = false;

            // 3. Give the guest a moment to receive the signal
            await new Promise(resolve => setTimeout(resolve, 800));

            // 4. Reset host state for next guest
            await resetHostForNewGuest();
        }
    }, [signaling, resetHostForNewGuest, sessionIdRef, isResettingRef]);

    const cleanupHost = useCallback(() => {
        if (pollIntervalRef.current) {
            clearInterval(pollIntervalRef.current);
            pollIntervalRef.current = null;
        }
        if (sessionTimeoutRef.current) {
            clearTimeout(sessionTimeoutRef.current);
            sessionTimeoutRef.current = null;
        }
    }, []);

    return {
        startHosting,
        resetHostForNewGuest,
        acceptIncoming,
        rejectIncoming,
        cleanupHost
    };
};
