import { useRef, useCallback, useEffect, useMemo } from 'react';
import { Network } from '@capacitor/network';
import { App } from '@capacitor/app';
import { MessageType, CallType, CallState } from '../types';
import { TEXTS } from '../constants';
import { useChat } from './useChat';
import { useWebRTC } from './useWebRTC';
import { useSignaling } from './useSignaling';
import { WebRTCManager } from '../services/WebRTCManager';
import { useSessionState } from './useSessionState';
import { useHeartbeat } from './useHeartbeat';
import { useSessionTimeouts } from './useSessionTimeouts';
import { useMediaContext } from '../contexts/MediaContext';
import { settingsService } from '../services/SettingsService';
import { keyExchangeService } from '../services/KeyExchangeService';

// Modular Hooks
import { useSessionProtocol } from './session/useSessionProtocol';
import { useSessionHost } from './session/useSessionHost';
import { useSessionGuest } from './session/useSessionGuest';
import { useSessionActions } from './session/useSessionActions';
import { useOnlineCall } from './session/useOnlineCall';

export const useSession = (
    onPlaySound: (type: 'msg' | 'sent') => void,
    onUnlockAudio: () => Promise<void>,
    onPlayRejection: () => void,
    onGuestCancelled?: () => void
) => {
    // --- Hooks ---
    const { signaling, cleanupSignaling } = useSignaling();
    const { webrtcRef, remoteStream, connectionState, isDataChannelOpen, initWebRTC, cleanupWebRTC } = useWebRTC();
    
    // --- State Management ---
    const { state, dispatch, appStateRef, isIntentionalRestartRef } = useSessionState();
    const media = useMediaContext();
    const { stream, checkHardware, startKeepAlive, stopKeepAlive } = media;
    const { appState, isReconnecting, error, remotePeer, sessionPassword } = state;

    // Background Keep-Alive
    useEffect(() => {
        // Trigger keep-alive during any active communication phase
        if (appState === 'active' || appState === 'incoming_call' || state.isCalling || state.outgoingCallRequest || state.incomingCallRequest) {
            startKeepAlive();
        } else {
            stopKeepAlive();
        }
    }, [appState, state.isCalling, state.outgoingCallRequest, state.incomingCallRequest, startKeepAlive, stopKeepAlive]);

    // --- Refs ---
    const sessionIdRef = useRef<string | null>(null);
    const roleRef = useRef<'host' | 'guest' | null>(null);
    const pendingAnswerRef = useRef<RTCSessionDescriptionInit | null>(null);
    const isHandshakeCompleteRef = useRef(false);
    const isGuestJoiningRef = useRef(false);
    const isResettingRef = useRef(false);
    const joinAttemptIdRef = useRef<number>(0);
    const isBackgroundRef = useRef(false);

    useEffect(() => {
        const subPromise = Network.addListener('networkStatusChange', (status) => {
            console.log("SESSION: Network status changed", status);
        });
        
        const appStateSubPromise = App.addListener('appStateChange', ({ isActive }) => {
            isBackgroundRef.current = !isActive;
        });

        return () => {
            subPromise.then(h => h.remove());
            appStateSubPromise.then(h => h.remove());
        };
    }, []);

    const sendData = useCallback((data: string | ArrayBuffer, channel: string = 'chat') => {
        if (webrtcRef.current && isDataChannelOpen) {
            webrtcRef.current.sendMessage(data, channel);
        } else if (sessionIdRef.current && typeof data === 'string') {
            // FALLBACK: Send via Firebase Relay if WebRTC is not connected
            console.log("SESSION: WebRTC not ready, using Firebase Relay for message.");
            try {
                const msg = JSON.parse(data);
                signaling.sendRelayMessage(sessionIdRef.current, msg);
            } catch (e) {
                console.error("SESSION: Failed to send relay message", e);
            }
        }
    }, [webrtcRef, isDataChannelOpen, signaling]);

    const getBufferedAmount = useCallback((channel: string = 'chat') => {
        return webrtcRef.current ? webrtcRef.current.getBufferedAmount(channel) : -1;
    }, [webrtcRef]);

    const { 
        messages, 
        setMessages,
        lastReaction, 
        handleChatMessage, 
        sendChatMessage, 
        clearMessages,
        fileTransferProgress
    } = useChat(onPlaySound, sendData, getBufferedAmount, roleRef, isBackgroundRef);

    // --- Heartbeat Logic ---
    const { startHeartbeat, handleHeartbeat, stopHeartbeat } = useHeartbeat(
        webrtcRef,
        signaling,
        appStateRef,
        roleRef,
        sessionIdRef,
        (quality) => dispatch({ type: 'SET_QUALITY', payload: quality }),
        (isReconnecting) => dispatch({ type: 'SET_RECONNECTING', payload: isReconnecting }),
        () => {
            console.warn("SESSION: Hard timeout reached.");
            dispatch({ type: 'SET_ERROR', payload: TEXTS.SESSION.CONN_LOST });
            cleanup(true, true);
        },
        state.isRelayMode,
        state.isAudioCall,
        state.isVideoCall,
        isIntentionalRestartRef
    );

    // --- Cleanup ---
    const cleanup = useCallback((deleteFromFirebase: boolean = true, keepError: boolean = false) => {
        console.log("SESSION: Cleanup initiated", { deleteFromFirebase, keepError, role: roleRef.current });
        joinAttemptIdRef.current++; 
        
        const sid = sessionIdRef.current;
        const role = roleRef.current;

        // Set role to null immediately to prevent any signaling callbacks from triggering logic
        roleRef.current = null;
        sessionIdRef.current = null;

        keyExchangeService.reset();

        if (sid && deleteFromFirebase) {
            signaling.deleteSession(sid).catch(e => console.error("SESSION: Failed to delete session", e));
        }
        
        pendingAnswerRef.current = null;
        isHandshakeCompleteRef.current = false;
        isGuestJoiningRef.current = false;
        
        stopHeartbeat();
        cleanupSignaling();
        cleanupWebRTC();
        cleanupHost();
        clearMessages();
        media.stopAll();
        
        dispatch({ type: 'RESET', payload: { keepError } });
    }, [cleanupSignaling, cleanupWebRTC, clearMessages, signaling, dispatch, stopHeartbeat, media]);

    // --- Helper: Check Ready for Incoming Call (Host Only) ---
    const checkReadyForIncomingCall = useCallback(() => {
        if (roleRef.current === 'host' && 
            appState === 'waiting_for_guest' && 
            isGuestJoiningRef.current && 
            connectionState === 'connected' && 
            isDataChannelOpen) {
                console.log("HOST: Connection fully established in background. Showing Incoming Call screen.");
                dispatch({ type: 'SET_APP_STATE', payload: 'incoming_call' });
        }
    }, [connectionState, isDataChannelOpen, dispatch, appState]);

    // --- Helper: Check Active State ---
    const checkActiveState = useCallback(() => {
        if (connectionState === 'connected' && isDataChannelOpen && !isHandshakeCompleteRef.current) {
            // Host should only start handshake if they have accepted the call (active state)
            if (roleRef.current === 'host' && appState !== 'active' && appState !== 'connecting_p2p') {
                console.log("SESSION: Connected but Host has not accepted yet. Waiting...");
                return;
            }
            
            // Guest should only start handshake if they are in connecting_p2p state
            // (which is set when status becomes 'connected' in useSessionGuest)
            if (roleRef.current === 'guest' && appState !== 'connecting_p2p' && appState !== 'active') {
                console.log("SESSION: Connected but waiting for Host to accept in Firebase...");
                return;
            }

            console.log("SESSION: WebRTC & DataChannel Ready. Starting Handshake (PING)...");
            webrtcRef.current.sendMessage(JSON.stringify({ 
                type: 'PING', 
                id: 'sys', 
                content: 'ping', 
                sender: roleRef.current || 'sys', 
                peerName: settingsService.get('offlineUserName') || settingsService.get('pagerCode') || undefined,
                timestamp: Date.now() 
            }), 'system');
            dispatch({ type: 'SET_RELAY_MODE', payload: false });
        }
    }, [connectionState, isDataChannelOpen, webrtcRef, dispatch, roleRef, appState]);

    // --- Protocol Logic ---
    const preWarmMedia = useCallback(async (type: 'audio' | 'video') => {
        const isVideo = type === 'video';
        let currentStream = media.stream;
        if (!currentStream) {
            currentStream = await media.getInitialStream(true, isVideo);
        }
        if (currentStream) {
            currentStream = await media.toggleAudio(true) || currentStream;
            if (isVideo) {
                currentStream = await media.toggleVideo(true) || currentStream;
            }
        }
        return currentStream;
    }, [media]);

    const {
        requestCall,
        acceptCallRequest,
        rejectCallRequest,
        endCall,
        handleCallSignal,
        cleanupCallTimeouts
    } = useOnlineCall(
        dispatch,
        roleRef,
        appStateRef,
        webrtcRef,
        signaling,
        sessionIdRef as React.MutableRefObject<string>,
        preWarmMedia,
        media.stopAll,
        state.outgoingCallRequest,
        state.incomingCallRequest,
        state.isAudioCall,
        state.isVideoCall,
        isIntentionalRestartRef,
        onPlayRejection
    );

    const { handleIncomingMessage } = useSessionProtocol({
        webrtcRef,
        signaling,
        dispatch,
        appStateRef,
        roleRef,
        sessionIdRef,
        isHandshakeCompleteRef,
        isCalling: state.isCalling,
        outgoingCallRequest: state.outgoingCallRequest,
        onUnlockAudio,
        startHeartbeat,
        handleHeartbeat,
        handleChatMessage,
        handleCallSignal,
        sendData,
        cleanup
    });

    // Use refs for handlers to avoid re-attaching relay listener when they change
    const handleIncomingMessageRef = useRef(handleIncomingMessage);
    const handleChatMessageRef = useRef(handleChatMessage);

    useEffect(() => {
        handleIncomingMessageRef.current = handleIncomingMessage;
    }, [handleIncomingMessage]);

    useEffect(() => {
        handleChatMessageRef.current = handleChatMessage;
    }, [handleChatMessage]);

    // --- Setup WebRTC Listeners ---
    const setupWebRTC = useCallback((role: 'host' | 'guest', rtcOverride?: WebRTCManager, initialOfferSdp?: string) => {
        const rtc = rtcOverride || webrtcRef.current;
        const sig = signaling;

        rtc.onIceCandidate = (candidate: RTCIceCandidate) => {
            if (sessionIdRef.current) {
                sig.sendCandidate(role, candidate);
            }
        };
        
        rtc.onMessage = (_label: string, data: any) => {
            if (data instanceof ArrayBuffer) {
                handleChatMessageRef.current(data);
                return;
            }
            try {
                const msg = JSON.parse(data);
                handleIncomingMessageRef.current(msg);
            } catch (e) {
                console.error("SESSION: Failed to parse message", e);
            }
        };

        if (role === 'host') {
            sig.onAnswer(async (answer) => {
                await rtc.setRemoteDescription(answer);
                pendingAnswerRef.current = null;
            });
        } else if (role === 'guest') {
            let lastOfferSdp = initialOfferSdp || '';
            sig.onOffer(async (offer) => {
                if (offer.sdp === lastOfferSdp) return;
                lastOfferSdp = offer.sdp || '';
                await rtc.setRemoteDescription(offer);
                const answer = await rtc.createAnswer();
                if (sessionIdRef.current) {
                    await sig.updateSessionAnswer(sessionIdRef.current, answer);
                }
            });
        }

        sig.onCandidates(role, async (candidate) => {
            await rtc.addIceCandidate(candidate);
        });

        if (sessionIdRef.current) {
            sig.onRelayMessage(sessionIdRef.current, role, (msg) => {
                // Ignore messages sent by me to avoid loops via Relay
                if (msg.sender === role) {
                    return;
                }
                console.log(`SESSION: Received message via Firebase Relay (from ${msg.sender}).`);
                handleIncomingMessageRef.current(msg);
            });
        }
    }, [signaling, webrtcRef]);

    // --- Host Logic ---
    const { startHosting, resetHostForNewGuest, acceptIncoming, rejectIncoming, cleanupHost } = useSessionHost({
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
        updateStream: (stream) => webrtcRef.current?.updateStream(stream),
        checkActiveState,
        onUnlockAudio,
        onGuestCancelled
    });

    // --- Guest Logic ---
    const { joinSession, cancelJoinSession } = useSessionGuest({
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
    });

    // --- Actions ---
    const { 
        sendMessage, 
        broadcastSignal, 
        sendReaction, 
        deleteMessage, 
        editMessage,
        updateStream, 
        skipToChat, 
        endSession 
    } = useSessionActions({
        sendChatMessage,
        setMessages,
        sendData,
        webrtcRef,
        dispatch,
        onUnlockAudio,
        startHeartbeat,
        appStateRef,
        sessionIdRef,
        roleRef,
        signaling,
        cleanup,
        isDataChannelOpen,
        incomingCallRequest: state.incomingCallRequest,
        checkHardware
    });

    // --- Effects ---
    
    // Pager Busy Status Sync
    useEffect(() => {
        const code = settingsService.get('pagerCode');
        if (code) {
            const isBusy = appState !== 'idle';
            signaling.setPagerBusy(code, isBusy);
        }
    }, [appState, signaling]);

    // Firebase Session Keep-Alive
    useEffect(() => {
        let interval: any;
        if (appState === 'waiting_for_guest' && roleRef.current === 'host') {
            interval = setInterval(() => {
                signaling.updateLastActive().catch(e => console.error("Failed to update lastActive", e));
            }, 120000); // Increased from 60000ms to 120000ms to save quota
        }
        return () => {
            if (interval) clearInterval(interval);
        };
    }, [appState, signaling]);

    // Timeouts
    useSessionTimeouts(
        appState,
        isReconnecting,
        (reason) => {
            dispatch({ type: 'SET_ERROR', payload: reason });
            cleanup(appState === 'waiting_for_host' ? false : true, true);
        }
    );

    // React to Connection State Changes
    useEffect(() => {
        console.log(`SESSION: Connection state changed to: ${connectionState}`, { 
            appState: appStateRef.current, 
            isIntentionalRestart: isIntentionalRestartRef.current,
            isReconnecting 
        });

        if (connectionState === 'connected') {
            dispatch({ type: 'SET_RECONNECTING', payload: false });
            // If we were in an intentional restart (e.g. call re-negotiation), we are now stable
            if (isIntentionalRestartRef.current) {
                console.log("SESSION: Connection stable after intentional restart. Clearing guard.");
                dispatch({ type: 'SET_INTENTIONAL_RESTART', payload: false });
            }
            checkActiveState();
            checkReadyForIncomingCall();
        } else if (connectionState === 'disconnected') {
            // If we are active, attempt to reconnect
            if (appStateRef.current === 'active' && !isReconnecting && !isIntentionalRestartRef.current) {
                console.log("SESSION: Connection disconnected. Attempting to reconnect...");
                dispatch({ type: 'SET_RECONNECTING', payload: true });
            }
        } else if (connectionState === 'failed') {
            // Ignore failure if we are intentionally reconnecting (e.g. ICE Restart for call)
            if (isIntentionalRestartRef.current) {
                console.log("SESSION: Connection failed during intentional restart. Ignoring as expected.");
                return;
            }

            console.warn("SESSION: Connection failed and NOT an intentional restart. Cleaning up...");
            if (appStateRef.current === 'connecting_p2p' || appStateRef.current === 'active') {
                if (roleRef.current === 'host' && sessionIdRef.current) {
                    console.log("SESSION: Connection failed. Attempting ICE Restart...");
                    signaling.clearCandidates().then(() => {
                        return webrtcRef.current.restartIce();
                    }).then(offer => {
                        if (offer) {
                            signaling.updateSessionOffer(sessionIdRef.current!, offer);
                        }
                    }).catch(err => {
                        console.error("SESSION: ICE Restart failed", err);
                        dispatch({ type: 'SET_ERROR', payload: TEXTS.SESSION.CONN_LOST });
                        cleanup(true, true);
                    });
                } else {
                    dispatch({ type: 'SET_ERROR', payload: TEXTS.SESSION.CONN_LOST });
                    cleanup(true, true);
                }
            }
        } else if (connectionState === 'closed') {
            if (appStateRef.current !== 'idle' && !isReconnecting && !isIntentionalRestartRef.current) {
                cleanup(false, false);
            }
        }
    }, [connectionState, isReconnecting, checkActiveState, checkReadyForIncomingCall, cleanup, dispatch, appStateRef, signaling, webrtcRef, isIntentionalRestartRef]);

    // React to Data Channel Open
    useEffect(() => {
        if (isDataChannelOpen) {
            checkActiveState();
            checkReadyForIncomingCall();
        } else {
            // Only trigger connection lost if we are not in the middle of a re-negotiation or reconnection
            if (appStateRef.current === 'active' && connectionState === 'connected' && !isIntentionalRestartRef.current && !isReconnecting) {
                console.log("SESSION: Data channel closed unexpectedly while connected.");
                dispatch({ type: 'SET_ERROR', payload: TEXTS.SESSION.CONN_LOST });
                cleanup(true, true);
            }
        }
    }, [isDataChannelOpen, checkActiveState, checkReadyForIncomingCall, appStateRef, connectionState, dispatch, cleanup, isIntentionalRestartRef, isReconnecting]);

    // Cleanup on unmount
    const cleanupRef = useRef(cleanup);
    useEffect(() => {
        cleanupRef.current = cleanup;
    }, [cleanup]);

    useEffect(() => {
        return () => {
            console.log("SESSION: Hook unmounting, performing cleanup...");
            cleanupRef.current(false, false);
        };
    }, []); // Only run on actual component unmount

    // Guest Join Logic: Update status to joined when connected
    useEffect(() => {
        if (roleRef.current === 'guest' && connectionState === 'connected' && appStateRef.current === 'connecting_p2p') {
             console.log("GUEST: P2P Connected. Updating status to 'joined' to notify Host.");
             signaling.updateStatus('joined');
        }
    }, [connectionState, signaling]);

    const flipCamera = useCallback(async () => {
        const newStream = await media.switchCamera();
        if (newStream && webrtcRef.current) {
            webrtcRef.current.updateStream(newStream);
        }
    }, [media, webrtcRef]);

    const setCallState = useCallback((audio: boolean, video: boolean) => {
        dispatch({ type: 'SET_CALL_STATE', payload: { audio, video } });
    }, [dispatch]);

    return useMemo(() => ({
        messages,
        appState,
        isReconnecting,
        isIntentionalRestart: state.isIntentionalRestart,
        isRelayMode: state.isRelayMode,
        connectionError: error,
        remotePeer,
        sessionPassword,
        remoteStream,
        lastReaction,
        isPeerRinging: state.isPeerRinging,
        isAudioCall: state.isAudioCall,
        isVideoCall: state.isVideoCall,
        isMicOn: media.isMicOn,
        isCamOn: media.isCamOn,
        callState: (state.isAudioCall || state.isVideoCall) ? 'active' : 
                   (state.incomingCallRequest ? 'incoming' : 
                   (state.outgoingCallRequest ? 'calling' : 'idle')) as CallState,
        callType: ((state.isVideoCall || state.outgoingCallRequest === 'video' || state.incomingCallRequest === 'video') 
            ? 'video' 
            : (state.isAudioCall || state.outgoingCallRequest === 'audio' || state.incomingCallRequest === 'audio') 
                ? 'audio' 
                : null) as CallType,
        
        startHosting,
        joinSession,
        cancelJoinSession,
        sendMessage,
        broadcastSignal,
        sendReaction,
        deleteMessage,
        editMessage,
        updateStream,
        acceptIncoming,
        rejectIncoming,
        endSession,
        skipToChat,
        requestCall,
        acceptCallRequest,
        rejectCallRequest,
        endCall,
        flipCamera,
        setCallState,
        incomingCallRequest: state.incomingCallRequest,
        outgoingCallRequest: state.outgoingCallRequest,
        cleanup,
        fileTransferProgress,
        media
    }), [
        messages,
        appState,
        isReconnecting,
        state.isIntentionalRestart,
        state.isRelayMode,
        error,
        remotePeer,
        sessionPassword,
        remoteStream,
        lastReaction,
        state.isPeerRinging,
        state.isAudioCall,
        state.isVideoCall,
        media.isMicOn,
        media.isCamOn,
        state.incomingCallRequest,
        state.outgoingCallRequest,
        
        startHosting,
        joinSession,
        cancelJoinSession,
        sendMessage,
        broadcastSignal,
        sendReaction,
        deleteMessage,
        editMessage,
        updateStream,
        acceptIncoming,
        rejectIncoming,
        endSession,
        skipToChat,
        requestCall,
        acceptCallRequest,
        rejectCallRequest,
        endCall,
        flipCamera,
        setCallState,
        state.incomingCallRequest,
        state.outgoingCallRequest,
        cleanup,
        fileTransferProgress,
        media
    ]);
};

