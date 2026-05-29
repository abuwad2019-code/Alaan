import { useCallback, useRef, useEffect } from 'react';
import { MessageType, CallType, CallState, CallSignal } from '../../types';
import { useBaseCall } from './useBaseCall';

export const useOfflineCall = (
    // State Setters
    setCallState: (state: CallState) => void,
    setCallType: (type: CallType) => void,
    setIsPeerRinging: (ringing: boolean) => void,
    setIncomingCallRequest: (req: CallType) => void,
    setOutgoingCallRequest: (req: CallType) => void,
    setIsMicOn: (on: boolean) => void,
    setIsCamOn: (on: boolean) => void,
    
    // Refs & Services
    roleRef: React.MutableRefObject<'host' | 'guest' | null>,
    peerConnectionRef: React.MutableRefObject<RTCPeerConnection | null>,
    makingOfferRef: React.MutableRefObject<boolean>,
    sendReliableSignal: (signal: CallSignal, channelLabel?: string) => void,
    sendData: (data: string | ArrayBuffer, channelLabel?: string) => void,
    initPeer: () => RTCPeerConnection,
    
    // Media
    preWarmMedia: (type: 'audio' | 'video') => Promise<MediaStream | null>,
    stopMedia: () => void,
    setLocalStream: (stream: MediaStream | null) => void,
    setRemoteStream: (stream: MediaStream | null) => void,
    toggleLocalAudio: (enabled?: boolean) => Promise<MediaStream | null>,
    toggleLocalVideo: (enabled?: boolean, ensureAudio?: boolean) => Promise<MediaStream | null>,
    activeTracksRef: React.MutableRefObject<Set<MediaStreamTrack>>,
    
    // Current States
    incomingCallRequest: CallType,
    outgoingCallRequest: CallType,
    currentCallState: CallState,
    isPeerRinging: boolean,
    
    // Utils
    onPlaySound: (type: 'msg' | 'sent') => void,
    onPlayRejection: () => void,
    startAlarm: () => Promise<void>,
    stopAlarm: () => void,
    startRingback: () => void,
    stopRingback: () => void,
    
    // IP Info
    localIP: string | null,
    peerIPRef: React.MutableRefObject<string | null>,
    sendMessage: (content: any, type?: MessageType) => void
) => {
    const {
        ringingTimeoutRef,
        answerTimeoutRef,
        cleanupCallTimeouts,
        startCallPing,
        updateLastPong
    } = useBaseCall();

    const currentCallStateRef = useRef<CallState>('idle');
    currentCallStateRef.current = currentCallState;

    const sendStatusSignals = useCallback((mic?: boolean, cam?: boolean) => {
        if (mic !== undefined) sendMessage(mic ? 'MIC_ON' : 'MIC_OFF', MessageType.SIGNAL);
        if (cam !== undefined) sendMessage(cam ? 'CAM_ON' : 'CAM_OFF', MessageType.SIGNAL);
    }, [sendMessage]);

    const lastCallActionRef = useRef<{ [ip: string]: number }>({});

    useEffect(() => {
        if (currentCallState === 'calling' && isPeerRinging) {
            startRingback();
        } else {
            stopRingback();
        }
    }, [currentCallState, isPeerRinging, startRingback, stopRingback]);

    const cleanupCall = useCallback(() => {
        const pIP = peerIPRef.current;
        if (pIP) {
            lastCallActionRef.current[pIP] = Date.now();
        }

        cleanupCallTimeouts();
        lastCallActionRef.current = {};
        stopRingback();
        stopAlarm();
        stopMedia();
        setRemoteStream(null);
        
        if (makingOfferRef) {
            makingOfferRef.current = false;
        }
        
        const pc = peerConnectionRef.current;
        if (pc) {
            try {
                // Ensure signaling state is handled if we were in the middle of negotiation
                if (pc.signalingState !== 'stable' && pc.signalingState !== 'closed') {
                    // Try to rollback if needed, but setLocalDescription is more reliable for cleanup
                    pc.setLocalDescription({ type: 'rollback' }).catch(() => {});
                }

                pc.getTransceivers().forEach(tr => {
                    try {
                        if (typeof (tr as any).stop === 'function') {
                            (tr as any).stop();
                        } else {
                            tr.direction = 'inactive';
                        }
                    } catch(e) {}
                    
                    if (tr.sender && tr.sender.track) {
                        try { tr.sender.track.stop(); } catch(e) {}
                        try { tr.sender.replaceTrack(null).catch(() => {}); } catch(e) {}
                    }
                });
            } catch (e) {
                console.error("OFFLINE_CALL: PC cleanup error", e);
            }
        }
        
        setCallState('idle');
        setCallType(null);
        setIsPeerRinging(false);
        setLocalStream(null);
        setIncomingCallRequest(null);
        setOutgoingCallRequest(null);
        setIsMicOn(false);
        setIsCamOn(false);
    }, [cleanupCallTimeouts, stopRingback, stopAlarm, stopMedia, peerConnectionRef, setCallState, setCallType, setIsPeerRinging, setLocalStream, setRemoteStream, setIncomingCallRequest, setOutgoingCallRequest, makingOfferRef, setIsMicOn, setIsCamOn, peerIPRef]);

    const requestCall = useCallback(async (type: 'audio' | 'video') => {
        cleanupCall();
        
        setCallType(type);
        setCallState('calling');
        setOutgoingCallRequest(type);
        
        console.log("[OFFLINE_CALL] Requesting call, sending immediate CALL_REQUEST signal (Reverse Offer/Answer)");
        sendReliableSignal({ 
            type: MessageType.SIGNAL, 
            content: 'CALL_REQUEST', 
            callType: type 
        }, 'system');
        
        // Ringback will start via useEffect when isPeerRinging becomes true

        if (ringingTimeoutRef.current) clearTimeout(ringingTimeoutRef.current);
        ringingTimeoutRef.current = setTimeout(() => {
            console.log("[OFFLINE_CALL] Ringing timeout reached. Ending call request.");
            cleanupCall();
        }, 30000); // 30s for session setup + ringing
    }, [cleanupCall, sendReliableSignal, setCallType, setCallState, setOutgoingCallRequest, ringingTimeoutRef]);

    const rejectCallRequest = useCallback(() => {
        sendReliableSignal({ type: MessageType.SIGNAL, content: 'CALL_REJECTED' }, 'system');
        stopAlarm();
        cleanupCall();
    }, [sendReliableSignal, cleanupCall, stopAlarm]);

    const acceptCallRequest = useCallback(async (forcedType?: CallType) => {
        const type = forcedType || incomingCallRequest;
        if (!type) {
            console.error("OFFLINE_CALL: No incoming call request to accept");
            return;
        }
        console.log(`[OFFLINE_CALL] Accepting ${type} call. Creating Offer (Reverse Negotiate).`);
        
        stopAlarm();
        setIncomingCallRequest(null);
        setCallState('connecting');
        cleanupCallTimeouts();
        
        try {
            const stream = await preWarmMedia(type);
            if (!stream) {
                console.error("[OFFLINE_CALL] Failed to get media stream for call");
                sendReliableSignal({ type: MessageType.SIGNAL, content: 'CALL_REJECTED' }, 'system');
                cleanupCall();
                return;
            }
            
            setLocalStream(stream);
            stream.getTracks().forEach(t => t.enabled = true);
            setIsMicOn(true);
            if (type === 'video') setIsCamOn(true);
            
            const pc = peerConnectionRef.current || initPeer();
            makingOfferRef.current = true;

            const transceiversConfig = pc.getTransceivers();
            const getActiveTr = (kind: string) => transceiversConfig.find(tr => 
                tr.receiver && tr.receiver.track && tr.receiver.track.kind === kind &&
                tr.direction !== 'stopped' && (tr as any).currentDirection !== 'stopped'
            );

            const existingAudioTr = getActiveTr('audio');
            if (existingAudioTr) existingAudioTr.direction = 'sendrecv';
            else pc.addTransceiver('audio', { direction: 'sendrecv' });

            const existingVideoTr = getActiveTr('video');
            if (type === 'video') {
                if (existingVideoTr) existingVideoTr.direction = 'sendrecv';
                else pc.addTransceiver('video', { direction: 'sendrecv' });
            } else {
                if (existingVideoTr) existingVideoTr.direction = 'inactive';
            }

            stream.getTracks().forEach(t => {
                activeTracksRef.current.add(t);
                try {
                    const existingTr = pc.getTransceivers().find(tr => 
                        tr.receiver && tr.receiver.track && tr.receiver.track.kind === t.kind &&
                        tr.direction !== 'stopped' && (tr as any).currentDirection !== 'stopped'
                    );
                    if (existingTr && existingTr.sender) {
                        existingTr.sender.replaceTrack(t).catch(e => console.error(e));
                    }
                } catch(e) {
                     console.error("Failed to add track:", e);
                }
            });

            const peerIP = peerIPRef.current;
            if (peerIP) {
                for (let mid = 0; mid <= 2; mid++) {
                    try {
                        const candidate = new RTCIceCandidate({
                            candidate: `candidate:1 1 UDP 2122260223 ${peerIP} 49152 typ host`,
                            sdpMid: mid.toString(),
                            sdpMLineIndex: mid
                        });
                        pc.addIceCandidate(candidate).catch(() => {});
                    } catch (e) {}
                }
            }

            await new Promise(r => setTimeout(r, 100));

            console.log("[OFFLINE_CALL] Creating Offer...");
            const offer = await pc.createOffer();
            await pc.setLocalDescription(offer);
            
            if (pc.iceGatheringState !== 'complete') {
                await new Promise<void>(resolve => {
                    const timeout = setTimeout(resolve, 3000);
                    const check = () => {
                        if (pc.iceGatheringState === 'complete') {
                            pc.removeEventListener('icegatheringstatechange', check);
                            clearTimeout(timeout);
                            resolve();
                        }
                    };
                    pc.addEventListener('icegatheringstatechange', check);
                });
            }

            const finalOffer = pc.localDescription || offer;
            
            sendReliableSignal({ 
                type: MessageType.SIGNAL, 
                content: 'CALL_ACCEPTED', 
                sdp: { type: finalOffer.type as RTCSdpType, sdp: finalOffer.sdp || '' }
            }, 'system');
            
            setCallState('active');
            currentCallStateRef.current = 'active';
            setIsPeerRinging(false);
            onPlaySound('sent');
            sendStatusSignals(true, type === 'video');
            
        } catch (e) {
            console.error("[OFFLINE_CALL] Error accepting call request:", e);
            cleanupCall();
        } finally {
            makingOfferRef.current = false;
        }
    }, [incomingCallRequest, sendReliableSignal, stopAlarm, cleanupCallTimeouts, cleanupCall, preWarmMedia, setLocalStream, setIsMicOn, setIsCamOn, peerConnectionRef, initPeer, makingOfferRef, onPlaySound, sendStatusSignals]);

    const endCall = useCallback(() => {
        sendReliableSignal({ type: MessageType.SIGNAL, content: 'CALL_ENDED' }, 'system');
        cleanupCall();
    }, [sendReliableSignal, cleanupCall]);

    const handleCallSignal = useCallback(async (msg: CallSignal, autoAccept: boolean = false) => {
        const content = msg.content;

        if (content === 'CALL_PING') {
            sendData(JSON.stringify({ type: MessageType.SIGNAL, content: 'CALL_PONG', sender: roleRef.current }), 'system');
            updateLastPong();
            return;
        } else if (content === 'CALL_PONG') {
            updateLastPong();
            return;
        }

        if (content === 'CALL_REQUEST') {
            // Deduplication & Cooldown Logic
            const now = Date.now();
            const pIP = peerIPRef.current;
            const lastAction = pIP ? lastCallActionRef.current[pIP] : 0;
            
            if (lastAction && (now - lastAction < 2000)) {
                console.log("[OFFLINE_CALL] Ignoring duplicate/late CALL_REQUEST during cooldown");
                return;
            }

            if (autoAccept) {
                console.log("[OFFLINE_CALL] Auto-accepting CALL_REQUEST (skipping busy check)");
                setCallType(msg.callType || null);
                setIncomingCallRequest(msg.callType || null);
                setCallState('connecting');
                currentCallStateRef.current = 'connecting';
                setTimeout(() => {
                    acceptCallRequest(msg.callType || null);
                }, 100);
                return;
            }

            if (currentCallStateRef.current === 'active' || currentCallStateRef.current === 'connecting' || currentCallStateRef.current === 'incoming') {
                if (currentCallStateRef.current === 'incoming') {
                    sendReliableSignal({ type: MessageType.SIGNAL, content: 'RINGING' }, 'system');
                } else {
                    sendReliableSignal({ type: MessageType.SIGNAL, content: 'BUSY' }, 'system');
                }
                return;
            }

            setCallType(msg.callType || null);
            setIncomingCallRequest(msg.callType || null);
            
            // Background setup delay: stay in 'connecting' for a short while before ringing
            console.log("[OFFLINE_CALL] Received CALL_REQUEST. Starting background setup delay before ringing.");
            setTimeout(() => {
                // Verify we are still in the same session context before transitioning to incoming
                if (currentCallStateRef.current === 'connecting' || currentCallStateRef.current === 'idle') {
                    setCallState('incoming');
                    currentCallStateRef.current = 'incoming';
                    sendReliableSignal({ type: MessageType.SIGNAL, content: 'RINGING' }, 'system');
                    
                    startAlarm().catch(() => {});
                    onPlaySound('msg');
                    
                    if (answerTimeoutRef.current) clearTimeout(answerTimeoutRef.current);
                    answerTimeoutRef.current = setTimeout(() => {
                        cleanupCall();
                    }, 45000);
                    
                    updateLastPong();
                    startCallPing(
                        () => {}, 
                        () => {
                            console.log("[OFFLINE_CALL] Caller heartbeat timeout during ringing");
                            cleanupCall();
                        },
                        2000,
                        10000
                    );
                }
            }, 1200); // 1.2 second background setup delay
            
        } else if (content === 'RINGING') {
            setIsPeerRinging(true);
            
            if (currentCallStateRef.current === 'active' || currentCallStateRef.current === 'connecting') {
                return;
            }

            if (ringingTimeoutRef.current) {
                clearTimeout(ringingTimeoutRef.current);
                ringingTimeoutRef.current = null;
            }
            
            answerTimeoutRef.current = setTimeout(() => {
                cleanupCall();
            }, 45000);
            
            updateLastPong();
            startCallPing(
                () => sendReliableSignal({ type: MessageType.SIGNAL, content: 'CALL_PING' }, 'system'),
                () => cleanupCall(),
                1000,
                5000
            );
            
        } else if (content === 'BUSY') {
            onPlayRejection();
            cleanupCall();
            onPlaySound('msg');
            
        } else if (content === 'CALL_CANCELLED') {
            console.log("[OFFLINE_CALL] Call cancelled by peer");
            stopAlarm();
            stopRingback();
            cleanupCall();

        } else if (content === 'CALL_ACCEPTED') {
            cleanupCallTimeouts();
            stopRingback();
            stopAlarm(); 

            if (msg.sdp) {
                console.log("[OFFLINE_CALL] Received CALL_ACCEPTED with Offer. Pre-warming sender media & creating Answer.");
                try {
                    const callType = outgoingCallRequest;
                    if (!callType) {
                         console.error("[OFFLINE_CALL] No outgoing call request found for acceptance");
                         return;
                    }
                    
                    const pc = peerConnectionRef.current || initPeer();
                    
                    if (pc.signalingState !== 'stable') {
                        console.log(`[OFFLINE_CALL] pc state is ${pc.signalingState}, rolling back before setting remote offer`);
                        await pc.setLocalDescription({ type: 'rollback' }).catch(() => {});
                    }

                    if (pc.signalingState === 'stable' || pc.signalingState === 'have-remote-offer') {
                        await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
                    } else {
                        console.warn(`[OFFLINE_CALL] Cannot set remote offer in state: ${pc.signalingState}`);
                        return; // Stop processing if state is incompatible
                    }

                    const stream = await preWarmMedia(callType);
                    if (stream) {
                        setLocalStream(stream);
                        stream.getTracks().forEach(t => t.enabled = true);
                        setIsMicOn(true);
                        if (callType === 'video') setIsCamOn(true);

                        const transceiversConfig = pc.getTransceivers();
                        const getActiveTr = (kind: string) => transceiversConfig.find(tr => 
                            tr.receiver && tr.receiver.track && tr.receiver.track.kind === kind &&
                            tr.direction !== 'stopped' && (tr as any).currentDirection !== 'stopped'
                        );

                        const existingAudioTr = getActiveTr('audio');
                        if (existingAudioTr) existingAudioTr.direction = 'sendrecv';
                        else pc.addTransceiver('audio', { direction: 'sendrecv' });

                        const existingVideoTr = getActiveTr('video');
                        if (callType === 'video') {
                            if (existingVideoTr) existingVideoTr.direction = 'sendrecv';
                            else pc.addTransceiver('video', { direction: 'sendrecv' });
                        } else {
                            if (existingVideoTr) existingVideoTr.direction = 'inactive';
                        }

                        stream.getTracks().forEach(t => {
                            activeTracksRef.current.add(t);
                            try {
                                const existingTr = pc.getTransceivers().find(tr => 
                                    tr.receiver && tr.receiver.track && tr.receiver.track.kind === t.kind &&
                                    tr.direction !== 'stopped' && (tr as any).currentDirection !== 'stopped'
                                );
                                if (existingTr && existingTr.sender) {
                                    existingTr.sender.replaceTrack(t).catch(e => console.error(e));
                                }
                            } catch(e) {
                                 console.error("Failed to add track:", e);
                            }
                        });
                    }

                    const peerIP = peerIPRef.current;
                    if (peerIP) {
                        for (let mid = 0; mid <= 2; mid++) {
                            try {
                                const candidate = new RTCIceCandidate({
                                    candidate: `candidate:1 1 UDP 2122260223 ${peerIP} 49152 typ host`,
                                    sdpMid: mid.toString(),
                                    sdpMLineIndex: mid
                                });
                                pc.addIceCandidate(candidate).catch(() => {});
                            } catch (e) {}
                        }
                    }

                    await new Promise(r => setTimeout(r, 100));

                    console.log("[OFFLINE_CALL] Creating Answer");
                    const answer = await pc.createAnswer();
                    await pc.setLocalDescription(answer);

                    if (pc.iceGatheringState !== 'complete') {
                        await new Promise<void>(resolve => {
                            const timeout = setTimeout(resolve, 3000);
                            const check = () => {
                                if (pc.iceGatheringState === 'complete') {
                                    pc.removeEventListener('icegatheringstatechange', check);
                                    clearTimeout(timeout);
                                    resolve();
                                }
                            };
                            pc.addEventListener('icegatheringstatechange', check);
                        });
                    }

                    const finalAnswer = pc.localDescription || answer;

                    sendReliableSignal({ 
                        type: MessageType.SIGNAL, 
                        content: 'CALL_CONFIRMED', 
                        sdp: { type: finalAnswer.type as RTCSdpType, sdp: finalAnswer.sdp || '' } 
                    }, 'system');
                    
                    const allTracks = pc.getReceivers().map(r => r.track).filter(t => t);
                    if (allTracks.length > 0) {
                        setRemoteStream(new MediaStream(allTracks));
                    }

                    setCallState('active');
                    currentCallStateRef.current = 'active';
                    setIsPeerRinging(false);
                    setOutgoingCallRequest(null);
                    onPlaySound('sent');
                    if (stream) sendStatusSignals(true, callType === 'video');

                } catch (e) {
                    console.error("[OFFLINE_CALL] CALL_ACCEPTED Error:", e);
                    cleanupCall();
                }
            }
            
        } else if (content === 'CALL_CONFIRMED') {
            stopAlarm();
            stopRingback();
            if (msg.sdp) {
                console.log("[OFFLINE_CALL] Received CALL_CONFIRMED (Answer)");
                const pc = peerConnectionRef.current;
                if (pc) {
                    try {
                        if (pc.signalingState === 'have-local-offer') {
                            await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));

                            const allTracks = pc.getReceivers().map(r => r.track).filter(t => t);
                            if (allTracks.length > 0) {
                                setRemoteStream(new MediaStream(allTracks));
                            }

                            // Inject synthetic ICE candidates for reliability
                            const peerIP = peerIPRef.current;
                            if (peerIP) {
                                for (let mid = 0; mid <= 2; mid++) {
                                    try {
                                        const candidate = new RTCIceCandidate({
                                            candidate: `candidate:1 1 UDP 2122260223 ${peerIP} 49152 typ host`,
                                            sdpMid: mid.toString(),
                                            sdpMLineIndex: mid
                                        });
                                        await pc.addIceCandidate(candidate);
                                    } catch (e) {}
                                }
                            }
                            
                            pc.getTransceivers().forEach(tr => {
                                if (tr.receiver.track.kind === 'audio' || tr.receiver.track.kind === 'video') {
                                    tr.direction = 'sendrecv';
                                }
                            });

                            setCallState('active');
                            currentCallStateRef.current = 'active';
                            setIsPeerRinging(false);
                            setIncomingCallRequest(null);
                            onPlaySound('sent');
                        }
                    } catch (e) {
                        console.error(`[OFFLINE_CALL] Error in CALL_CONFIRMED handler:`, e);
                        cleanupCall();
                    }
                }
            }
            
        } else if (content === 'CALL_REJECTED' || content === 'CALL_ENDED') {
            if (content === 'CALL_REJECTED') {
                onPlayRejection();
            }
            stopAlarm();
            stopRingback();
            cleanupCall();
        }
    }, [currentCallStateRef, incomingCallRequest, outgoingCallRequest, setCallType, setCallState, setIncomingCallRequest, sendReliableSignal, startAlarm, onPlaySound, cleanupCall, setIsPeerRinging, preWarmMedia, setLocalStream, setIsMicOn, setIsCamOn, sendData, roleRef, cleanupCallTimeouts, stopRingback, stopAlarm, peerConnectionRef, initPeer, activeTracksRef, setOutgoingCallRequest, updateLastPong, startCallPing, answerTimeoutRef, ringingTimeoutRef, sendStatusSignals, peerIPRef]);

    return {
        requestCall,
        acceptCallRequest,
        rejectCallRequest,
        endCall,
        handleCallSignal,
        cleanupCall
    };
};

