import { useRef, useCallback, useMemo } from 'react';
import { WebRTCManager } from '../services/WebRTCManager';
import { SignalingManager } from '../services/SignalingManager';
import { AppSessionState } from '../types';

export const useHeartbeat = (
    webrtcRef: React.MutableRefObject<WebRTCManager>,
    signaling: SignalingManager,
    appStateRef: React.MutableRefObject<AppSessionState>,
    roleRef: React.MutableRefObject<'host' | 'guest' | null>,
    sessionIdRef: React.MutableRefObject<string | null>,
    setSessionQuality: (quality: 'Good' | 'Poor' | 'Disconnected') => void,
    setIsReconnecting: (isReconnecting: boolean) => void,
    onHardTimeout: () => void,
    isRelayMode: boolean,
    isAudioCall: boolean,
    isVideoCall: boolean,
    isIntentionalRestartRef: React.MutableRefObject<boolean>
) => {
    const heartbeatTimerRef = useRef<any>(null);
    const lastHeartbeatRef = useRef<number>(Date.now());
    const lastIceRestartRef = useRef<number>(0);

    const startHeartbeat = useCallback(() => {
        if (heartbeatTimerRef.current) clearInterval(heartbeatTimerRef.current);
        
        lastHeartbeatRef.current = Date.now();
        lastIceRestartRef.current = 0;
        heartbeatTimerRef.current = setInterval(() => {
            if (appStateRef.current === 'active' || appStateRef.current === 'connecting_p2p') {
                // Send PING
                webrtcRef.current.sendMessage(JSON.stringify({ type: 'HEARTBEAT_PING', sender: roleRef.current || 'sys', timestamp: Date.now() }), 'system');
                
                const now = Date.now();
                const diff = now - lastHeartbeatRef.current;
                
                // Context-aware thresholds - Must be larger than the heartbeat interval (5000ms)
                let poorThreshold = 10000;
                let disconnectedThreshold = 18000;
                let iceRestartThreshold = 25000;
                let hardTimeoutThreshold = 60000;

                if (isIntentionalRestartRef.current) {
                    // Call setup/re-negotiation: Be very tolerant
                    poorThreshold = 20000;
                    disconnectedThreshold = 40000;
                    iceRestartThreshold = 55000;
                    hardTimeoutThreshold = 100000;
                } else if (isRelayMode) {
                    // Chat only: Be very tolerant
                    poorThreshold = 15000;
                    disconnectedThreshold = 25000;
                    iceRestartThreshold = 40000;
                    hardTimeoutThreshold = 150000; // 2.5 minutes
                } else if (isVideoCall) {
                    // Video call: Slightly stricter but still above interval
                    poorThreshold = 7000;
                    disconnectedThreshold = 12000;
                } else if (isAudioCall) {
                    // Audio call: Intermediate
                    poorThreshold = 8000;
                    disconnectedThreshold = 15000;
                }

                if (diff > disconnectedThreshold) {
                    setSessionQuality('Disconnected');
                    // Only trigger full-screen reconnecting UI if NOT in relay mode
                    if (!isRelayMode) setIsReconnecting(true);
                } else if (diff > poorThreshold) {
                    setSessionQuality('Poor');
                    if (!isRelayMode) setIsReconnecting(true);
                } else {
                    setSessionQuality('Good');
                    setIsReconnecting(false);
                }

                // ICE Restart logic
                if (diff > iceRestartThreshold && (now - lastIceRestartRef.current > 15000)) {
                    console.log("SESSION: Peer lost (Heartbeat timeout). Attempting ICE Restart...");
                    if (roleRef.current === 'host' && sessionIdRef.current) {
                        webrtcRef.current.restartIce().then(offer => {
                            if (offer) {
                                signaling.updateSessionOffer(sessionIdRef.current!, offer);
                            }
                        });
                    }
                    lastIceRestartRef.current = now;
                }

                // Hard timeout
                if (diff > hardTimeoutThreshold) {
                    console.warn("SESSION: Hard timeout reached.");
                    onHardTimeout();
                }
            }
        }, 5000); // Increased from 3000ms to 5000ms to save resources
    }, [webrtcRef, signaling, appStateRef, roleRef, sessionIdRef, setSessionQuality, setIsReconnecting, onHardTimeout, isRelayMode, isAudioCall, isVideoCall, isIntentionalRestartRef]);

    const handleHeartbeat = useCallback((type: 'PING' | 'PONG') => {
        if (type === 'PING') {
            webrtcRef.current.sendMessage(JSON.stringify({ type: 'HEARTBEAT_PONG', sender: roleRef.current || 'sys', timestamp: Date.now() }), 'system');
        }
        lastHeartbeatRef.current = Date.now();
        setSessionQuality('Good');
        setIsReconnecting(false);
    }, [webrtcRef, setSessionQuality, setIsReconnecting]);

    const stopHeartbeat = useCallback(() => {
        if (heartbeatTimerRef.current) {
            clearInterval(heartbeatTimerRef.current);
            heartbeatTimerRef.current = null;
        }
    }, []);

    return useMemo(() => ({ startHeartbeat, handleHeartbeat, stopHeartbeat }), [startHeartbeat, handleHeartbeat, stopHeartbeat]);
};
