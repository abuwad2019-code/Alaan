import { useCallback } from 'react';
import { MessageType, CallSignal, CallSignalContent } from '../../types';
import { WebRTCManager } from '../../services/WebRTCManager';
import { SignalingManager } from '../../services/SignalingManager';
import { useBaseCall } from './useBaseCall';

export const useOnlineCall = (
    dispatch: React.Dispatch<any>,
    roleRef: React.MutableRefObject<'host' | 'guest' | null>,
    appStateRef: React.MutableRefObject<string>,
    webrtcRef: React.MutableRefObject<WebRTCManager | null>,
    signaling: SignalingManager,
    sessionIdRef: React.MutableRefObject<string>,
    preWarmMedia: (type: 'audio' | 'video') => Promise<MediaStream | null>,
    stopMedia: () => void,
    outgoingCallRequest: 'audio' | 'video' | null,
    incomingCallRequest: 'audio' | 'video' | null,
    isAudioCall: boolean,
    isVideoCall: boolean,
    isIntentionalRestartRef: React.MutableRefObject<boolean>,
    onPlayRejection: () => void
) => {
    const {
        ringingTimeoutRef,
        answerTimeoutRef,
        cleanupCallTimeouts,
        startCallPing,
        updateLastPong
    } = useBaseCall();

    const sendCallSignal = useCallback((signal: Partial<CallSignal>) => {
        const payload: CallSignal = {
            type: MessageType.SIGNAL,
            sender: roleRef.current || undefined,
            timestamp: Date.now(),
            content: signal.content as CallSignalContent,
            ...signal
        };
        
        if (appStateRef.current === 'active' && webrtcRef.current?.isChannelOpen('system')) {
            webrtcRef.current.sendMessage(JSON.stringify(payload), 'system');
        } else {
            signaling.sendRelayMessage(sessionIdRef.current, payload);
        }
    }, [appStateRef, webrtcRef, signaling, roleRef, sessionIdRef]);

    const requestCall = useCallback(async (type: 'audio' | 'video') => {
        console.log(`SESSION: Requesting ${type} call (Reverse Offer/Answer).`);
        cleanupCallTimeouts();
        sendCallSignal({ content: 'CALL_REQUEST', callType: type });
        dispatch({ type: 'SET_OUTGOING_CALL_REQUEST', payload: type });
        dispatch({ type: 'SET_PEER_RINGING', payload: false });

        ringingTimeoutRef.current = setTimeout(() => {
            console.log("CALL: Ringing timeout reached. Ending call request.");
            dispatch({ type: 'SET_ERROR', payload: "المستخدم غير متاح حالياً" });
            dispatch({ type: 'SET_OUTGOING_CALL_REQUEST', payload: null });
            sendCallSignal({ content: 'CALL_ENDED' });
            cleanupCallTimeouts();
        }, 15000);
    }, [sendCallSignal, dispatch, cleanupCallTimeouts, ringingTimeoutRef]);

    const rejectCallRequest = useCallback(() => {
        sendCallSignal({ content: 'CALL_REJECTED' });
        dispatch({ type: 'SET_INCOMING_CALL_REQUEST', payload: null });
        dispatch({ type: 'SET_PEER_RINGING', payload: false });
        cleanupCallTimeouts();
        webrtcRef.current?.stopStreaming();
        stopMedia();
    }, [sendCallSignal, dispatch, cleanupCallTimeouts, stopMedia, webrtcRef]);

    const acceptCallRequest = useCallback(async () => {
        const type = incomingCallRequest;
        if (!type) {
            console.error("ONLINE_CALL: No incoming call request to accept");
            return;
        }
        console.log(`ONLINE_CALL: Accepting ${type} call`);
        
        // Clear incoming request immediately to stop vibration
        dispatch({ type: 'SET_INCOMING_CALL_REQUEST', payload: null });
        cleanupCallTimeouts();
        
        // Set intentional restart guard IMMEDIATELY
        isIntentionalRestartRef.current = true;
        dispatch({ type: 'SET_INTENTIONAL_RESTART', payload: true });
        
        const stream = await preWarmMedia(type);
        if (!stream) {
            console.error("ONLINE_CALL: Failed to get media stream for call");
            dispatch({ type: 'SET_INTENTIONAL_RESTART', payload: false });
            isIntentionalRestartRef.current = false;
            dispatch({ type: 'SET_ERROR', payload: "تعذر الوصول للكاميرا أو الميكروفون." });
            sendCallSignal({ content: 'CALL_REJECTED' });
            stopMedia();
            return;
        }

        const pc = webrtcRef.current?.getPeerConnection();
        if (pc) {
            console.log("ONLINE_CALL: Updating stream for Receiver");
            
            try {
                await webrtcRef.current?.updateStream(stream);
                
                // Small delay to ensure tracks are fully processed by the PC
                await new Promise(resolve => setTimeout(resolve, 100));

                console.log("ONLINE_CALL: Creating Offer for Sender");
                const offer = await pc.createOffer();
                await pc.setLocalDescription(offer);

                if (pc.iceGatheringState !== 'complete') {
                    console.log("ONLINE_CALL: Waiting for ICE gathering for Offer...");
                    await new Promise<void>(resolve => {
                        const check = () => {
                            if (pc.iceGatheringState === 'complete') {
                                pc.removeEventListener('icegatheringstatechange', check);
                                resolve();
                            }
                        };
                        pc.addEventListener('icegatheringstatechange', check);
                        setTimeout(() => {
                            pc.removeEventListener('icegatheringstatechange', check);
                            resolve();
                        }, 5000);
                    });
                }

                const finalOffer = pc.localDescription || offer;
                sendCallSignal({ 
                    content: 'CALL_ACCEPTED', 
                    sdp: { type: finalOffer.type as RTCSdpType, sdp: finalOffer.sdp || '' } 
                });

                dispatch({ type: 'START_CALL', payload: { type, isIncoming: true } });
                dispatch({ type: 'SET_RELAY_MODE', payload: false });
                
                // Fallback timeout in case connection never reaches 'connected' state
                setTimeout(() => {
                    if (isIntentionalRestartRef.current) {
                        dispatch({ type: 'SET_INTENTIONAL_RESTART', payload: false });
                    }
                }, 20000);
                
                console.log("ONLINE_CALL: Call accepted, waiting for confirmation");
            } catch (e) {
                console.error("ONLINE_CALL: Error accepting call", e);
                dispatch({ type: 'SET_INTENTIONAL_RESTART', payload: false });
                isIntentionalRestartRef.current = false;
                sendCallSignal({ content: 'CALL_REJECTED' });
                dispatch({ type: 'SET_CALL_STATE', payload: { audio: false, video: false } });
                stopMedia();
            }
        }
    }, [incomingCallRequest, preWarmMedia, webrtcRef, sendCallSignal, dispatch, cleanupCallTimeouts, stopMedia]);

    const endCall = useCallback(() => {
        console.log("ONLINE_CALL: Ending call");
        sendCallSignal({ content: 'CALL_ENDED' });
        dispatch({ type: 'SET_CALL_STATE', payload: { audio: false, video: false } });
        dispatch({ type: 'SET_OUTGOING_CALL_REQUEST', payload: null });
        dispatch({ type: 'SET_INCOMING_CALL_REQUEST', payload: null });
        dispatch({ type: 'SET_PEER_RINGING', payload: false });
        cleanupCallTimeouts();
        webrtcRef.current?.stopStreaming();
        stopMedia();
    }, [sendCallSignal, dispatch, cleanupCallTimeouts, stopMedia, webrtcRef]);

    const handleCallSignal = useCallback(async (signalObj: CallSignal) => {
        const content = signalObj.content;

        if (content === 'CALL_PING') {
            sendCallSignal({ content: 'CALL_PONG' });
            updateLastPong();
            return;
        } else if (content === 'CALL_PONG') {
            updateLastPong();
            return;
        }

        if (content === 'CALL_REQUEST') {
            if (incomingCallRequest || outgoingCallRequest || isAudioCall || isVideoCall) {
                sendCallSignal({ content: 'BUSY' });
                return;
            }
            
            dispatch({ type: 'SET_INCOMING_CALL_REQUEST', payload: signalObj.callType });
            sendCallSignal({ content: 'RINGING' });
            
            cleanupCallTimeouts();
            updateLastPong();
            
            answerTimeoutRef.current = setTimeout(() => {
                dispatch({ type: 'SET_INCOMING_CALL_REQUEST', payload: null });
                sendCallSignal({ content: 'CALL_ENDED' });
                webrtcRef.current?.stopStreaming();
                stopMedia();
                cleanupCallTimeouts();
            }, 45000);

            startCallPing(
                () => {}, // No ping needed for incoming side initially, just monitoring
                () => {
                    console.log("CALL: Incoming call heartbeat timeout.");
                    dispatch({ type: 'SET_INCOMING_CALL_REQUEST', payload: null });
                    cleanupCallTimeouts();
                    stopMedia();
                }
            );
        }
        else if (content === 'RINGING') {
            dispatch({ type: 'SET_PEER_RINGING', payload: true });
            if (ringingTimeoutRef.current) clearTimeout(ringingTimeoutRef.current);
            
            answerTimeoutRef.current = setTimeout(() => {
                dispatch({ type: 'SET_OUTGOING_CALL_REQUEST', payload: null });
                dispatch({ type: 'SET_PEER_RINGING', payload: false });
                sendCallSignal({ content: 'CALL_ENDED' });
                webrtcRef.current?.stopStreaming();
                stopMedia();
            }, 45000);

            startCallPing(
                () => sendCallSignal({ content: 'CALL_PING' }),
                () => {
                    console.log("CALL: Outgoing call heartbeat timeout.");
                    dispatch({ type: 'SET_OUTGOING_CALL_REQUEST', payload: null });
                    dispatch({ type: 'SET_PEER_RINGING', payload: false });
                    cleanupCallTimeouts();
                    stopMedia();
                }
            );
        }
        else if (content === 'BUSY') {
            onPlayRejection();
            dispatch({ type: 'SET_ERROR', payload: "المستخدم مشغول بمكالمة أخرى." });
            dispatch({ type: 'SET_OUTGOING_CALL_REQUEST', payload: null });
            cleanupCallTimeouts();
            stopMedia();
        }
        else if (content === 'CALL_ACCEPTED') {
            cleanupCallTimeouts();
            dispatch({ type: 'SET_PEER_RINGING', payload: false });
            
            if (signalObj.sdp) {
                const pc = webrtcRef.current?.getPeerConnection();
                if (pc) {
                    try {
                        const callType = outgoingCallRequest;
                        if (!callType) {
                             console.error("ONLINE_CALL: No outgoing call request found for acceptance");
                             return;
                        }
                        console.log(`ONLINE_CALL: Call accepted by peer for type ${callType}, completing negotiation`);
                        
                        // Set intentional restart guard IMMEDIATELY
                        isIntentionalRestartRef.current = true;
                        dispatch({ type: 'SET_INTENTIONAL_RESTART', payload: true });
                        
                        await pc.setRemoteDescription(new RTCSessionDescription(signalObj.sdp));

                        const stream = await preWarmMedia(callType);
                        if (stream) {
                            console.log("ONLINE_CALL: Updating stream for Sender");
                            await webrtcRef.current?.updateStream(stream);
                        }
                        
                        // Small delay to ensure tracks are fully processed by the PC
                        await new Promise(resolve => setTimeout(resolve, 100));

                        const answer = await pc.createAnswer();
                        console.log("ONLINE_CALL: Created Answer");
                        await pc.setLocalDescription(answer);

                        if (pc.iceGatheringState !== 'complete') {
                            await new Promise<void>(resolve => {
                                const check = () => {
                                    if (pc.iceGatheringState === 'complete') {
                                        pc.removeEventListener('icegatheringstatechange', check);
                                        resolve();
                                    }
                                };
                                pc.addEventListener('icegatheringstatechange', check);
                                setTimeout(() => {
                                    pc.removeEventListener('icegatheringstatechange', check);
                                    resolve();
                                }, 5000);
                            });
                        }

                        const finalAnswer = pc.localDescription || answer;
                        sendCallSignal({ 
                            content: 'CALL_CONFIRMED', 
                            sdp: { type: finalAnswer.type as RTCSdpType, sdp: finalAnswer.sdp || '' } 
                        });

                        dispatch({ type: 'START_CALL', payload: { type: callType, isIncoming: false } });
                        dispatch({ type: 'SET_RELAY_MODE', payload: false });
                        
                        // Fallback timeout in case connection never reaches 'connected' state
                        setTimeout(() => {
                            if (isIntentionalRestartRef.current) {
                                dispatch({ type: 'SET_INTENTIONAL_RESTART', payload: false });
                            }
                        }, 20000);
                    } catch (e) {
                        console.error("ONLINE_CALL: Error completing call negotiation", e);
                        dispatch({ type: 'SET_INTENTIONAL_RESTART', payload: false });
                        isIntentionalRestartRef.current = false;
                        sendCallSignal({ content: 'CALL_ENDED' });
                        dispatch({ type: 'SET_OUTGOING_CALL_REQUEST', payload: null });
                        dispatch({ type: 'SET_CALL_STATE', payload: { audio: false, video: false } });
                        stopMedia();
                    }
                }
            }
        }
        else if (content === 'CALL_CONFIRMED') {
            console.log("ONLINE_CALL: Received Call Confirmation (Answer). Completing negotiation.");
            if (signalObj.sdp) {
                const pc = webrtcRef.current?.getPeerConnection();
                if (pc) {
                    try {
                        // Set intentional restart guard BEFORE setRemoteDescription
                        isIntentionalRestartRef.current = true;
                        dispatch({ type: 'SET_INTENTIONAL_RESTART', payload: true });
                        
                        await pc.setRemoteDescription(new RTCSessionDescription(signalObj.sdp));
                        
                        // Ensure we are in the correct state
                        const callType = incomingCallRequest;
                        if (callType) {
                            dispatch({ type: 'START_CALL', payload: { type: callType, isIncoming: true } });
                        }
                        
                        // Fallback timeout
                        setTimeout(() => {
                            if (isIntentionalRestartRef.current) {
                                dispatch({ type: 'SET_INTENTIONAL_RESTART', payload: false });
                            }
                        }, 15000);
                    } catch (e) {
                        console.error("ONLINE_CALL: Error in CALL_CONFIRMED", e);
                        dispatch({ type: 'SET_INTENTIONAL_RESTART', payload: false });
                        isIntentionalRestartRef.current = false;
                    }
                }
            }
        }
        else if (content === 'CALL_REJECTED' || content === 'CALL_ENDED') {
            console.log(`ONLINE_CALL: Call ${content === 'CALL_REJECTED' ? 'rejected' : 'ended'} by peer`);
            if (content === 'CALL_REJECTED') {
                onPlayRejection();
            }
            dispatch({ type: 'SET_CALL_STATE', payload: { audio: false, video: false } });
            dispatch({ type: 'SET_INCOMING_CALL_REQUEST', payload: null });
            dispatch({ type: 'SET_OUTGOING_CALL_REQUEST', payload: null });
            dispatch({ type: 'SET_PEER_RINGING', payload: false });
            cleanupCallTimeouts();
            webrtcRef.current?.stopStreaming();
            stopMedia();
        }
        else if (content === 'MIC_ON' || content === 'MIC_OFF') {
            dispatch({ type: 'UPDATE_PEER_SIGNAL', payload: { isMicOn: content === 'MIC_ON' } });
        }
        else if (content === 'CAM_ON' || content === 'CAM_OFF') {
            dispatch({ type: 'UPDATE_PEER_SIGNAL', payload: { isCamOn: content === 'CAM_ON' } });
        }
    }, [incomingCallRequest, outgoingCallRequest, isAudioCall, isVideoCall, sendCallSignal, dispatch, cleanupCallTimeouts, stopMedia, preWarmMedia, webrtcRef, updateLastPong, startCallPing, answerTimeoutRef, ringingTimeoutRef]);

    return {
        requestCall,
        acceptCallRequest,
        rejectCallRequest,
        endCall,
        handleCallSignal,
        cleanupCallTimeouts
    };
};
