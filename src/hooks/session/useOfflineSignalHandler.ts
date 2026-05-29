import { useEffect, useRef } from 'react';
import { LocalDiscoveryService } from '../../services/LocalDiscoveryService';
import { backgroundService } from '../../services/BackgroundService';
import { AppView } from '../../types';

export const useOfflineSignalHandler = (
    discoveryService: LocalDiscoveryService,
    callStateRef: React.MutableRefObject<any>,
    isConnectedRef: React.MutableRefObject<boolean>,
    peerIPRef: React.MutableRefObject<string | null>,
    incomingRequestRef: React.MutableRefObject<{ip: string, name: string, timestamp?: number} | null>,
    recentlyRejectedRef: React.MutableRefObject<Map<string, number>>,
    isSuppressedRef: React.MutableRefObject<boolean>,
    isBackgroundRef: React.MutableRefObject<boolean>,
    peerConnectionRef: React.MutableRefObject<RTCPeerConnection | null>,
    candidateQueueRef: React.MutableRefObject<RTCIceCandidateInit[]>,
    connReqIntervalRef: React.MutableRefObject<NodeJS.Timeout | null>,
    acceptTimeoutRef: React.MutableRefObject<NodeJS.Timeout | null>,
    acceptIntervalRef: React.MutableRefObject<NodeJS.Timeout | null>,
    setIncomingRequest: (req: {ip: string, name: string} | null) => void,
    setCallState: (target: any) => void,
    setPeerIP: (ip: string | null) => void,
    setConnectionError: (error: string | null) => void,
    startAlarm: () => void,
    stopAlarm: () => void,
    stopRingback: () => void,
    onPlayRejection: () => void,
    rejectConnectionRequest: () => void,
    acceptConnectionRequest: () => void,
    suppressRinging: () => void,
    acceptCallRequest: (type: 'audio' | 'video') => void,
    cleanup: () => void,
    createOfferUDP: () => Promise<string>,
    handleOfferUDP: (scannedData: string, signalingIP?: string) => Promise<string>,
    handleAnswer: (scannedData: string, signalingIP?: string) => Promise<void>,
    handleSystemMessage: (msg: any, ip?: string, autoAccept?: boolean) => Promise<void>,
    setSessionIntent?: (intent: string | null) => void,
    setView?: (view: AppView) => void,
    autoAcceptCallRef?: React.MutableRefObject<boolean>,
    setConnectedPeerName?: (name: string | null) => void
) => {
    const recentlyCancelledRef = useRef<string | null>(null);
    useEffect(() => {
        const handler = async (signal: any, ip: string, isAccepting?: boolean, isRejecting?: boolean, isAutoWakeup?: boolean) => {
            const currentCallState = callStateRef.current;
            const currentIsConnected = isConnectedRef.current;
            const now = Date.now();
            
            console.log(`OFFLINE: Signal received from ${ip}: ${signal.type}`, { isAccepting, isRejecting });

            if (signal.type === 'connection_request') {
                if (isRejecting) {
                    backgroundService.cancelCallNotification();
                    if (incomingRequestRef.current && incomingRequestRef.current.ip === ip) {
                        rejectConnectionRequest();
                    } else {
                        recentlyRejectedRef.current.set(ip, Date.now());
                        discoveryService.sendSignal(ip, { type: 'connection_reject' });
                    }
                    return;
                }

                if (isAccepting) {
                    if ((currentCallState === 'connecting' || currentIsConnected) && peerIPRef.current === ip) {
                        discoveryService.sendSignal(ip, { type: 'connection_ack' });
                        return;
                    }

                    console.log("OFFLINE: Auto-accepting session request from native signal with intent:", signal.intent);
                    if (signal.intent === 'direct_audio') {
                        if (setSessionIntent) setSessionIntent('direct_audio_callee');
                        if (autoAcceptCallRef) autoAcceptCallRef.current = true;
                    }
                    if (setConnectedPeerName) setConnectedPeerName(signal.name);
                    
                    suppressRinging();
                    
                    backgroundService.cancelCallNotification();
                    discoveryService.stopDiscovery();

                    const req = { ip, name: signal.name, intent: signal.intent };
                    incomingRequestRef.current = { ...req, timestamp: now };
                    setIncomingRequest(req);
                    
                    setCallState('connecting');
                    callStateRef.current = 'connecting';
                    setPeerIP(ip);
                    peerIPRef.current = ip;

                    setTimeout(async () => {
                        await discoveryService.initSocket();
                        acceptConnectionRequest();
                    }, 200);
                    
                    return;
                }

                // Check if existing request is stale (e.g. background app killed or throttled)
                const isIncomingRequestStale = incomingRequestRef.current && incomingRequestRef.current.timestamp && (now - incomingRequestRef.current.timestamp > 45000);
                if (isIncomingRequestStale) {
                    console.log("OFFLINE: Clearing stale incoming request");
                    incomingRequestRef.current = null;
                    setIncomingRequest(null);
                }

                if (recentlyCancelledRef.current === ip) {
                    console.log(`OFFLINE: Ignoring late connection_request from ${ip} as it was recently cancelled.`);
                    return;
                }

                if (currentCallState !== 'idle' || currentIsConnected || incomingRequestRef.current) {
                    if (peerIPRef.current === ip || (incomingRequestRef.current && incomingRequestRef.current.ip === ip)) {
                        if (currentCallState === 'connecting' || currentIsConnected) {
                            discoveryService.sendSignal(ip, { type: 'connection_accept' });
                        } else {
                            discoveryService.sendSignal(ip, { type: 'connection_ack' });
                        }
                    } else {
                        console.log(`OFFLINE: Busy! Rejecting request from ${ip} because already occupied with ${peerIPRef.current || incomingRequestRef.current?.ip}`);
                        discoveryService.sendSignal(ip, { type: 'connection_reject', reason: 'busy' });
                    }
                    return;
                }

                const myPassword = discoveryService.getPassword();
                if (myPassword && signal.password !== myPassword) {
                    discoveryService.sendSignal(ip, { type: 'connection_reject', reason: 'invalid_password' });
                    return;
                }

                const lastRejected = recentlyRejectedRef.current.get(ip);
                if (lastRejected && Date.now() - lastRejected < 10000) {
                    return;
                }

                if (recentlyRejectedRef.current.size > 50) {
                    const purgeNow = Date.now();
                    Array.from(recentlyRejectedRef.current.entries()).forEach(([key, time]) => {
                        if (purgeNow - time > 60000) recentlyRejectedRef.current.delete(key);
                    });
                }
                
                discoveryService.stopDiscovery(); 

                const req = { ip, name: signal.name, intent: signal.intent };

                if (signal.intent === 'direct_audio') {
                    console.log("OFFLINE: Auto-accepting direct_audio connection request");
                    if (setSessionIntent) setSessionIntent('direct_audio_callee');
                    if (setConnectedPeerName) setConnectedPeerName(signal.name);
                    
                    if (isAccepting || isAutoWakeup) {
                        if (autoAcceptCallRef) autoAcceptCallRef.current = true;
                    }

                    suppressRinging();
                    incomingRequestRef.current = { ...req, timestamp: now };
                    setIncomingRequest(req);
                    
                    setCallState('connecting');
                    callStateRef.current = 'connecting';
                    setPeerIP(ip);
                    peerIPRef.current = ip;

                    setTimeout(async () => {
                        await discoveryService.initSocket();
                        acceptConnectionRequest();
                    }, 200);
                    return;
                }

                incomingRequestRef.current = { ...req, timestamp: now };
                setIncomingRequest(req);
                
                // Sound alarm only if not suppressed (e.g. not auto-accepting from native)
                if (!isSuppressedRef.current) {
                    startAlarm();
                }
            } else if (signal.type === 'local_reject') {
                setIncomingRequest(null);
                incomingRequestRef.current = null;
                stopRingback();
                stopAlarm();
                discoveryService.resumeDiscoveryAndBroadcasting();
                setCallState('idle');
                callStateRef.current = 'idle';
            } else if (signal.type === 'connection_accept') {
                stopRingback();
                
                if (currentCallState === 'connecting' && peerIPRef.current === ip) {
                    discoveryService.sendSignal(ip, { type: 'connection_ack' });
                    return;
                }

                if (currentIsConnected || (currentCallState !== 'requesting' && currentCallState !== 'connecting')) {
                    return;
                }
                
                if (connReqIntervalRef.current) {
                    clearInterval(connReqIntervalRef.current);
                    connReqIntervalRef.current = null;
                }
                
                if (peerConnectionRef.current) {
                    peerConnectionRef.current.close();
                    peerConnectionRef.current = null;
                }

                setCallState('connecting');
                callStateRef.current = 'connecting';
                setPeerIP(ip);
                peerIPRef.current = ip; 
                
                // Set timeout for the host side as well
                if (acceptTimeoutRef.current) clearTimeout(acceptTimeoutRef.current);
                acceptTimeoutRef.current = setTimeout(() => {
                    if (callStateRef.current === 'connecting' && !isConnectedRef.current) {
                        setConnectionError("انتهى وقت محاولة الاتصال");
                        cleanup();
                    }
                    acceptTimeoutRef.current = null;
                }, 20 * 1000); // 20 seconds fallback

                discoveryService.sendSignal(ip, { type: 'connection_ack' });
                
                setTimeout(async () => {
                    if (callStateRef.current !== 'connecting') return;
                    
                    const offerStr = await createOfferUDP();
                    discoveryService.sendSignal(ip, { type: 'webrtc_offer', sdp: offerStr });
                }, 800);
            } else if (signal.type === 'connection_reject' || signal.type === 'connection_cancel') {
                stopRingback();
                onPlayRejection();

                if (signal.type === 'connection_cancel') {
                    recentlyCancelledRef.current = ip;
                    setTimeout(() => { if (recentlyCancelledRef.current === ip) recentlyCancelledRef.current = null; }, 5000);
                }

                if (connReqIntervalRef.current) {
                    clearInterval(connReqIntervalRef.current);
                    connReqIntervalRef.current = null;
                }
                discoveryService.resumeDiscoveryAndBroadcasting();
                
                if (currentCallState === 'calling' || currentCallState === 'requesting' || currentCallState === 'connecting' || incomingRequestRef.current) {
                    if (signal.reason === 'invalid_password') {
                        setConnectionError("كلمة المرور غير صحيحة");
                    } else if (signal.reason === 'busy') {
                        setConnectionError("المستخدم مشغول حالياً");
                    } else if (signal.type === 'connection_reject') {
                        setConnectionError("تم رفض طلب الجلسة");
                    } // else connection_cancel, just close quietly
                    
                    if (incomingRequestRef.current && incomingRequestRef.current.ip === ip) {
                         setIncomingRequest(null);
                         incomingRequestRef.current = null;
                         stopAlarm();
                         backgroundService.cancelCallNotification();
                    }

                    setCallState('idle');
                    callStateRef.current = 'idle';
                    cleanup();
                }
            } else if (signal.type === 'connection_bye') {
                cleanup();
            } else if (signal.type === 'connection_ack') {
                if (acceptIntervalRef.current) {
                    clearInterval(acceptIntervalRef.current);
                    acceptIntervalRef.current = null;
                }
            } else if (signal.type === 'webrtc_offer') {
                if (currentIsConnected || currentCallState !== 'connecting') {
                    return;
                }
                if (peerIPRef.current === ip && peerConnectionRef.current) {
                    return;
                }
                
                if (acceptTimeoutRef.current) {
                    clearTimeout(acceptTimeoutRef.current);
                }
                acceptTimeoutRef.current = setTimeout(() => {
                    if (callStateRef.current === 'connecting' && !isConnectedRef.current) {
                        setConnectionError("فشل إنشاء الاتصال المباشر");
                        cleanup();
                    }
                    acceptTimeoutRef.current = null;
                }, 15000); // Wait up to 15s for the answer to connect
                
                if (acceptIntervalRef.current) {
                    clearInterval(acceptIntervalRef.current);
                    acceptIntervalRef.current = null;
                }

                if (peerConnectionRef.current) {
                    peerConnectionRef.current.close();
                    peerConnectionRef.current = null;
                }

                setCallState('connecting');
                callStateRef.current = 'connecting';
                setPeerIP(ip);
                peerIPRef.current = ip;
                
                const answerStr = await handleOfferUDP(signal.sdp, ip);
                discoveryService.sendSignal(ip, { type: 'webrtc_answer', sdp: answerStr });
            } else if (signal.type === 'webrtc_answer') {
                if (currentIsConnected || currentCallState !== 'connecting') return;
                await handleAnswer(signal.sdp, ip);
            } else if (signal.type === 'call_signal') {
                const msg = signal.payload;
                
                if (msg.content === 'CALL_REQUEST' && isAccepting) {
                    backgroundService.cancelCallNotification();
                    handleSystemMessage(msg, ip, true);
                    return;
                }
                
                handleSystemMessage(msg, ip);
            } else if (signal.type === 'ice_candidate') {
                if (peerConnectionRef.current) {
                    try {
                        let candidate = signal.candidate.candidate;
                        if (ip && (candidate.includes('.local') || candidate.includes('0.0.0.0'))) {
                            const parts = candidate.split(' ');
                            if (parts.length >= 5) {
                                parts[4] = ip;
                                candidate = parts.join(' ');
                            }
                        }
                        const iceCandidate = new RTCIceCandidate({ ...signal.candidate, candidate });
                        if (peerConnectionRef.current.remoteDescription && peerConnectionRef.current.remoteDescription.type) {
                            await peerConnectionRef.current.addIceCandidate(iceCandidate);
                        } else {
                            candidateQueueRef.current.push(iceCandidate);
                        }
                    } catch (e) {
                    }
                }
            }
        };

        discoveryService.setOnSignalReceived(handler);

        const handleNativeSignal = (e: any) => {
            const { data, ip, isAccepting, isRejecting, isAutoWakeup } = e.detail;
            let parsedData = data;
            if (typeof data === 'string') {
                try { parsedData = JSON.parse(data); } catch (err) { return; }
            }
            if (parsedData) {
                // Unwrap if it's a standard Discovery packet to ensure handler gets the pure signal
                const signal = (parsedData.type === 'signal' && parsedData.payload) ? parsedData.payload : parsedData;
                handler(signal, ip, isAccepting, isRejecting, isAutoWakeup);
            }
        };

        window.addEventListener('incoming_native_signal', handleNativeSignal as any);

        return () => {
            window.removeEventListener('incoming_native_signal', handleNativeSignal as any);
        };
    }, [
        acceptConnectionRequest, acceptCallRequest, handleSystemMessage, rejectConnectionRequest,
        cleanup, stopRingback, stopAlarm, onPlayRejection, createOfferUDP, handleOfferUDP, handleAnswer,
        callStateRef, isConnectedRef, peerIPRef, incomingRequestRef, recentlyRejectedRef, isSuppressedRef,
        isBackgroundRef, peerConnectionRef, candidateQueueRef, connReqIntervalRef, acceptTimeoutRef,
        acceptIntervalRef, setIncomingRequest, setCallState, setPeerIP, setConnectionError, startAlarm,
        discoveryService
    ]);
};
