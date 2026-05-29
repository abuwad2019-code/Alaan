import { useCallback, useRef } from 'react';
import { Network } from '@capacitor/network';
import { generatePeerId } from '../../services/sessionService';
import { TEXTS } from '../../constants';
import { WebRTCManager } from '../../services/WebRTCManager';
import { keyExchangeService } from '../../services/KeyExchangeService';
import { deviceIdentityService } from '../../services/DeviceIdentityService';

import { statsService } from '../../services/StatsService';
import { settingsService } from '../../services/SettingsService';

interface UseSessionGuestProps {
    cleanup: (deleteFromFirebase?: boolean, keepError?: boolean) => void;
    setupWebRTC: (role: 'host' | 'guest', rtcOverride?: WebRTCManager, initialOfferSdp?: string) => void;
    signaling: any;
    initWebRTC: (role: 'host' | 'guest') => void;
    checkActiveState: () => void;
    onUnlockAudio: () => Promise<void>;
    onPlayRejection: () => void;
    dispatch: React.Dispatch<any>;
    appStateRef: React.MutableRefObject<string>;
    webrtcRef: React.MutableRefObject<any>;
    sessionIdRef: React.MutableRefObject<string | null>;
    roleRef: React.MutableRefObject<'host' | 'guest' | null>;
    isHandshakeCompleteRef: React.MutableRefObject<boolean>;
}

export const useSessionGuest = ({
    cleanup,
    setupWebRTC,
    signaling,
    initWebRTC,
    checkActiveState,
    onUnlockAudio,
    onPlayRejection,
    dispatch,
    appStateRef,
    webrtcRef,
    sessionIdRef,
    roleRef,
    isHandshakeCompleteRef
}: UseSessionGuestProps) => {

    const hostIdentityStatusRef = useRef<'trusted' | 'new_peer' | 'untrusted_key_changed' | 'pending'>('pending');

    const joinSession = useCallback(async (password: string, initialStream?: MediaStream) => {
        cleanup();
        const attemptId = Date.now(); // Simple attempt ID
        
        roleRef.current = 'guest';
        try {
            // Early network check
            const netStatus = await Network.getStatus();
            if (!netStatus.connected) {
                throw new Error(TEXTS.ERRORS.NO_NET);
            }

            const sessionId = await generatePeerId(password);
            
            sessionIdRef.current = sessionId;
            dispatch({ type: 'SET_PASSWORD', payload: password });

            console.log(`GUEST: Checking if session ${sessionId} exists...`);
            const exists = await Promise.race([
                signaling.checkSessionExists(sessionId),
                new Promise<boolean>((_, reject) => setTimeout(() => reject(new Error("انتهت مهلة الاتصال بالخادم. يرجى المحاولة مرة أخرى.")), 30000))
            ]);
            if (!exists) {
                console.log(`GUEST: Session ${sessionId} not found.`);
                throw new Error("الجلسة غير موجودة أو انتهت");
            }

            console.log(`GUEST: Fetching session data for ${sessionId}...`);
            const data = await Promise.race([
                signaling.getSessionData(sessionId, password),
                new Promise<any>((_, reject) => setTimeout(() => reject(new Error("انتهت مهلة الاتصال بالخادم. يرجى المحاولة مرة أخرى.")), 30000))
            ]);
            if (!data || !data.offer) {
                console.log(`GUEST: Invalid session data for ${sessionId}.`, data);
                throw new Error("بيانات الجلسة غير صالحة");
            }

            // Set host name if available in session doc
            if (data.hostName) {
                dispatch({ type: 'UPDATE_PEER_SIGNAL', payload: { name: data.hostName } });
            }

            // Check if session is already occupied or resetting
            let currentData = data;
            if (currentData.status === 'resetting') {
                console.log("GUEST: Session is resetting. Waiting a moment...");
                await new Promise(resolve => setTimeout(resolve, 2000));
                // Retry getting data once
                currentData = await signaling.getSessionData(sessionId, password);
            }

            if (currentData.status !== 'waiting' && currentData.status !== 'ice_restarting') {
                console.warn("GUEST: Session status is not 'waiting' (current: " + currentData.status + "). Someone else might be joining.");
                throw new Error("الجلسة مشغولة حالياً بطلب آخر");
            }

            signaling.prepareSession(sessionId, password);
            initWebRTC('guest');
            const rtc = webrtcRef.current; 
            setupWebRTC('guest', rtc, data.offer.sdp);

            // Verify host's signature
            let hostIdentityStatus: 'trusted' | 'new_peer' | 'untrusted_key_changed' | 'pending' = 'pending';
            if (data.hostIdentityPubKey && data.hostIdentitySig && data.hostPK) {
                console.log("GUEST: Verifying host pre-signature...");
                const expectedMessage = `${sessionId}:${data.hostPK}`;
                const isValid = await deviceIdentityService.verifyMessage(
                    expectedMessage,
                    data.hostIdentitySig,
                    data.hostIdentityPubKey
                );
                if (isValid) {
                    hostIdentityStatus = await deviceIdentityService.verifyAndRecordPeerIdentity(
                        data.hostName || "Host",
                        data.hostIdentityPubKey
                    );
                    console.log(`GUEST: Host signature verified successfully. Status: ${hostIdentityStatus}`);
                } else {
                    console.error("GUEST: Host signature verification FAILED!");
                    hostIdentityStatus = 'untrusted_key_changed';
                }
            } else {
                console.warn("GUEST: Missing host identity parameters in session offer.");
            }
            hostIdentityStatusRef.current = hostIdentityStatus;

            keyExchangeService.reset();
            const publicKey = await keyExchangeService.generateKeyPair();
            if (data.hostPK) {
                console.log("GUEST: Found Host Public Key. Deriving shared secret...");
                await keyExchangeService.deriveSharedKey(data.hostPK);
            }
            
            if (initialStream) {
                initialStream.getTracks().forEach(track => rtc.addTrack(track, initialStream));
            }

            await rtc.setRemoteDescription(data.offer);

            const answer = await rtc.createAnswer();

            const guestName = settingsService.get('offlineUserName') || settingsService.get('pagerCode') || 'Guest';

            // Sign guest's ephemeral key
            const guestIdentityPubKey = await deviceIdentityService.getMyPublicKeyB64();
            const guestIdentitySig = await deviceIdentityService.signMessage(`${sessionId}:${publicKey}`);

            await signaling.joinSession(sessionId, answer, publicKey, guestName, guestIdentityPubKey, guestIdentitySig);
            
            // Listen for session updates to get host name
            signaling.onSessionUpdate((data: any) => {
                if (data.hostName) {
                    dispatch({ type: 'UPDATE_PEER_SIGNAL', payload: { name: data.hostName } });
                }
            });
            
            dispatch({ type: 'SET_APP_STATE', payload: 'waiting_for_host' });

            let hasSeenHandshaking = false;
            signaling.onStatusChange((newStatus: string | null) => {
                if (!roleRef.current) return; // Ignore events if we've already cleaned up
                
                console.log(`GUEST: Status changed to ${newStatus}`);
                
                if (!newStatus) {
                    console.log("GUEST: Session deleted by Host (or ended).");
                    dispatch({ type: 'SET_ERROR', payload: TEXTS.SESSION.SESSION_ENDED });
                    cleanup(false, true);
                    return;
                }

                if (newStatus === 'waiting') {
                    // If we were waiting for host or connecting, and it goes back to waiting,
                    // it means our request was reset by host or withdrawn.
                    if (appStateRef.current === 'waiting_for_host' || appStateRef.current === 'connecting_p2p') {
                        console.log("GUEST: Request was reset by host or withdrawn.");
                        cleanup(false, false); // Go back to join screen
                    }
                }

                if (newStatus === 'ended') {
                     console.log("GUEST: Session ended by Host.");
                     dispatch({ type: 'SET_ERROR', payload: TEXTS.SESSION.SESSION_ENDED });
                     cleanup(false, true);
                     return;
                }

                if (newStatus === 'handshaking') hasSeenHandshaking = true;

                if (newStatus === 'ice_restarting') {
                    console.log("GUEST: Host initiated ICE Restart. Waiting for new offer...");
                    dispatch({ type: 'SET_RECONNECTING', payload: true });
                }

                if (newStatus === 'connected') {
                    dispatch({ 
                        type: 'SET_REMOTE_PEER', 
                        payload: { 
                            id: 'host', 
                            isMicOn: false, 
                            isCamOn: false, 
                            quality: 'Good',
                            identityStatus: hostIdentityStatusRef.current
                        } 
                    });
                    
                    // Record session for stats
                    statsService.recordSession('join');

                    if (isHandshakeCompleteRef.current) {
                        dispatch({ type: 'SET_APP_STATE', payload: 'active' });
                        onUnlockAudio();
                    } else {
                        dispatch({ type: 'SET_APP_STATE', payload: 'connecting_p2p' });
                        checkActiveState();
                    }
                } else if (newStatus === 'rejected') {
                    onPlayRejection();
                    dispatch({ type: 'SET_ERROR', payload: TEXTS.SESSION.JOIN_REJECTED });
                    // Small delay to ensure the UI has time to process the rejection before cleanup
                    setTimeout(() => cleanup(false, true), 500);
                } else if (newStatus === 'waiting' && hasSeenHandshaking) {
                    // Point 1: Remove redundant toast for guest
                    // Small delay to ensure the UI has time to process the cancellation before cleanup
                    setTimeout(() => cleanup(false, false), 500);
                }
            });

        } catch (e: any) {
            console.error("GUEST: Join failed", e);
            dispatch({ type: 'SET_ERROR', payload: e.message || TEXTS.ERRORS.JOIN_FAILED });
            cleanup(false, true);
            throw e;
        }
    }, [cleanup, setupWebRTC, signaling, initWebRTC, checkActiveState, onUnlockAudio, dispatch, appStateRef, webrtcRef, sessionIdRef, roleRef, isHandshakeCompleteRef]);

    const cancelJoinSession = useCallback(async () => {
        if (roleRef.current !== 'guest' || !sessionIdRef.current) return;
        
        console.log("GUEST: Cancelling join request...");
        try {
            // Set status back to 'waiting' to notify host that we withdrew
            await signaling.updateStatus('waiting');
        } catch (e) {
            console.error("GUEST: Failed to send cancel signal", e);
        }
        
        // Cleanup locally - don't delete from firebase because host owns the session
        cleanup(false, false);
    }, [signaling, cleanup, sessionIdRef, roleRef]);

    return { joinSession, cancelJoinSession };
};
