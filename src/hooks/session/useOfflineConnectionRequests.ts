import { useState, useRef, useCallback, useEffect } from 'react';
import { CallState } from '../../types';
import { backgroundService } from '../../services/BackgroundService';
import { LocalDiscoveryService } from '../../services/LocalDiscoveryService';

export const useOfflineConnectionRequests = (
    discoveryService: LocalDiscoveryService,
    callStateRef: React.MutableRefObject<CallState>,
    setCallState: (state: CallState) => void,
    isConnectedRef: React.MutableRefObject<boolean>,
    peerIPRef: React.MutableRefObject<string | null>,
    setPeerIP: (ip: string | null) => void,
    startRingback: () => void,
    stopRingback: () => void,
    startAlarm: () => void,
    stopAlarm: () => void,
    cleanup: () => void,
    autoAcceptCallRef?: React.MutableRefObject<boolean>,
    setConnectedPeerName?: (name: string | null) => void,
    discoveredPeers?: any[]
) => {
    const [incomingRequest, _setIncomingRequest] = useState<{ ip: string, name: string, timestamp: number, intent?: string } | null>(null);
    const incomingRequestRef = useRef<{ ip: string, name: string, timestamp: number, intent?: string } | null>(null);
    
    const setIncomingRequest = useCallback((req: { ip: string, name: string, intent?: string } | null) => {
        const enrichedReq = req ? { ...req, timestamp: Date.now() } : null;
        incomingRequestRef.current = enrichedReq;
        _setIncomingRequest(enrichedReq);
    }, []);

    const recentlyRejectedRef = useRef<Map<string, number>>(new Map());
    const [isSuppressed, setIsSuppressed] = useState(false);
    const isSuppressedRef = useRef(false);
    const isInitializingRef = useRef(true);

    // Initial lock period at startup
    useEffect(() => {
        const timer = setTimeout(() => {
            isInitializingRef.current = false;
        }, 4000); // 4s buffer for offline discovery to settle
        return () => clearTimeout(timer);
    }, []);

    const connReqIntervalRef = useRef<NodeJS.Timeout | null>(null);
    const acceptTimeoutRef = useRef<NodeJS.Timeout | null>(null);
    const acceptIntervalRef = useRef<NodeJS.Timeout | null>(null);

    // Initial ref sync
    useEffect(() => {
        incomingRequestRef.current = incomingRequest;
    }, [incomingRequest]);

    // Sync ref with state
    useEffect(() => {
        isSuppressedRef.current = isSuppressed;
    }, [isSuppressed]);

    // Handle alarm sound for incoming requests
    useEffect(() => {
        if (incomingRequest) {
            // SILENT for direct_audio intents OR if suppressed OR during initialization
            const shouldBeSilent = isSuppressed || isInitializingRef.current || incomingRequest.intent === 'direct_audio';
            
            if (!shouldBeSilent) {
                startAlarm();
            }
            
            // Auto-timeout incoming request after 30 seconds
            const timer = setTimeout(() => {
                setIncomingRequest(null);
                discoveryService.resumeDiscoveryAndBroadcasting();
            }, 30000);
            
            return () => {
                clearTimeout(timer);
                if (!shouldBeSilent) {
                    stopAlarm();
                }
            };
        } else {
            stopAlarm();
        }
    }, [incomingRequest, startAlarm, stopAlarm, discoveryService, isSuppressed]);

    const suppressRinging = useCallback(() => {
        console.log("OFFLINE: Suppressing ringing UI for auto-accept");
        setIsSuppressed(true);
        // Reset after 5 seconds
        setTimeout(() => { setIsSuppressed(false); }, 5000);
    }, []);

    const [sessionIntent, setSessionIntent] = useState<string | null>(null);
    const requestConnection = useCallback((ip: string, myName: string, password?: string, intent?: string) => {
        setSessionIntent(intent === 'direct_audio' ? 'direct_audio_caller' : (intent || null));
        setCallState('requesting');
        callStateRef.current = 'requesting';
        setPeerIP(ip);
        peerIPRef.current = ip;
        
        // Find peer name if possible
        const dp = discoveredPeers?.find(p => p.ip === ip);
        if (dp && setConnectedPeerName) {
            setConnectedPeerName(dp.name);
        }
        
        // Delay ringback slightly to synchronize with signal arrival
        const ringbackTimeout = setTimeout(() => {
            if (callStateRef.current === 'requesting') {
                startRingback();
            }
        }, 400);
        
        discoveryService.stopDiscovery();
        
        // Send request multiple times for reliability over UDP
        const send = () => {
            if (callStateRef.current !== 'requesting') {
                if (connReqIntervalRef.current) {
                    clearInterval(connReqIntervalRef.current);
                    connReqIntervalRef.current = null;
                }
                return;
            }
            discoveryService.sendSignal(ip, { type: 'connection_request', name: myName, password, intent });
        };
        send();
        const interval = setInterval(send, 800);
        connReqIntervalRef.current = interval;
        
        // Timeout if no response
        const timeout = setTimeout(() => {
            clearInterval(interval);
            clearTimeout(ringbackTimeout);
            stopRingback(); // Stop ringback tone
            if (callStateRef.current === 'requesting') {
                discoveryService.resumeDiscoveryAndBroadcasting();
                setCallState('idle');
                callStateRef.current = 'idle';
            }
        }, 30000);
    }, [discoveryService, startRingback, stopRingback, callStateRef, setCallState]);

    const acceptConnectionRequest = useCallback(async () => {
        const req = incomingRequest || incomingRequestRef.current;
        if (req) {
            const targetIp = req.ip;

            if (req.intent) {
                const intentToSet = req.intent === 'direct_audio' ? 'direct_audio_callee' : req.intent;
                console.log(`OFFLINE: Setting sessionIntent for receiver: ${intentToSet}`);
                setSessionIntent(intentToSet);
            }
            
            if (setConnectedPeerName) {
                setConnectedPeerName(req.name);
            }

            setIncomingRequest(null);
            incomingRequestRef.current = null;
            stopAlarm(); // Stop ringing
            backgroundService.cancelCallNotification();
            setPeerIP(targetIp);
            peerIPRef.current = targetIp;
            setCallState('connecting');
            callStateRef.current = 'connecting';
            
            discoveryService.stopDiscovery();
            stopAlarm(); // Stop ringing alarm when accepting connection
            
            // Timeout if no offer is received
            if (acceptTimeoutRef.current) clearTimeout(acceptTimeoutRef.current);
            acceptTimeoutRef.current = setTimeout(() => {
                if (callStateRef.current === 'connecting' && !isConnectedRef.current) {
                    cleanup(); // Use cleanup for a more robust reset
                }
                acceptTimeoutRef.current = null;
            }, 15000); // Increased to 15s
            
            // Send accept multiple times until ACK or Offer is received
            const send = () => {
                if (isConnectedRef.current || callStateRef.current !== 'connecting') {
                    if (acceptIntervalRef.current) {
                        clearInterval(acceptIntervalRef.current);
                        acceptIntervalRef.current = null;
                    }
                    return;
                }
                discoveryService.sendSignal(targetIp, { type: 'connection_accept' });
            };

            // Ensure socket is ready
            await discoveryService.initSocket();
            
            // Initial burst for immediate delivery
            send();
            setTimeout(send, 50);
            setTimeout(send, 150);
            setTimeout(send, 300);
            setTimeout(send, 500);
            setTimeout(send, 800);
            setTimeout(send, 1200);
            setTimeout(send, 1800);

            if (acceptIntervalRef.current) clearInterval(acceptIntervalRef.current);
            acceptIntervalRef.current = setInterval(send, 800);
        }
    }, [incomingRequest, discoveryService, stopAlarm, cleanup, callStateRef, setCallState, peerIPRef, setPeerIP, isConnectedRef]);

    const rejectConnectionRequest = useCallback(() => {
        if (incomingRequest) {
            const targetIp = incomingRequest.ip;
            recentlyRejectedRef.current.set(targetIp, Date.now());
            setIncomingRequest(null);
            incomingRequestRef.current = null;
            stopAlarm(); // Stop ringing
            backgroundService.cancelCallNotification();
            
            discoveryService.resumeDiscoveryAndBroadcasting(); // Resume discovery after rejection
            
            // Send reject multiple times for reliability
            const send = () => {
                discoveryService.sendSignal(targetIp, { type: 'connection_reject' });
            };
            send();
            setTimeout(send, 200);
            setTimeout(send, 500);
            setTimeout(send, 1000);
        }
    }, [incomingRequest, discoveryService, stopAlarm]);

    const cleanupRequests = useCallback(() => {
        if (connReqIntervalRef.current) {
            clearInterval(connReqIntervalRef.current);
            connReqIntervalRef.current = null;
        }
        if (acceptTimeoutRef.current) {
            clearTimeout(acceptTimeoutRef.current);
            acceptTimeoutRef.current = null;
        }
        if (acceptIntervalRef.current) {
            clearInterval(acceptIntervalRef.current);
            acceptIntervalRef.current = null;
        }
    }, []);

    return {
        incomingRequest,
        setIncomingRequest,
        incomingRequestRef,
        recentlyRejectedRef,
        isSuppressed,
        isSuppressedRef,
        suppressRinging,
        requestConnection,
        acceptConnectionRequest,
        rejectConnectionRequest,
        cleanupRequests,
        connReqIntervalRef,
        acceptIntervalRef,
        acceptTimeoutRef,
        sessionIntent,
        setSessionIntent
    };
};
