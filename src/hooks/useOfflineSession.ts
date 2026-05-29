import { useState, useRef, useCallback, useMemo, useEffect } from 'react';
import { ChatMessage, MessageType, CallState, CallType, PeerState, AppSessionState, AppView } from '../types';
import { compressSignal, decompressSignal } from '../utils/offlineUtils';
import { useChat } from './useChat';
import { App } from '@capacitor/app';
import { LocalDiscoveryService, DiscoveredPeer } from '../services/LocalDiscoveryService';
import { useUdpSignaling } from './useUdpSignaling';
import { useMedia } from './useMedia';
import { useOfflineCall } from './session/useOfflineCall';
import { useOfflineConnectionRequests } from './session/useOfflineConnectionRequests';
import { useOfflineSignalHandler } from './session/useOfflineSignalHandler';
import { backgroundService } from '../services/BackgroundService';
import { settingsService } from '../services/SettingsService';
import { useOfflineDataChannels } from './session/useOfflineDataChannels';
import { useOfflineWebRTC } from './session/useOfflineWebRTC';
import { useAppStore } from '../store/useAppStore';

export const useOfflineSession = (
    isOfflineMode: boolean,
    onPlaySound: (type: 'msg' | 'sent') => void,
    onPlayRejection: () => void,
    startAlarm: () => Promise<void>,
    stopAlarm: () => void,
    startRingback: () => void,
    stopRingback: () => void,
    setView: (view: AppView) => void
) => {
    const {
        localIP,
        discoveredPeers,
        isBroadcasting,
        isDiscovering,
        isScanningSubnet,
        startBroadcasting,
        stopBroadcasting,
        startDiscovery,
        stopDiscovery,
        scanSubnet,
        discoveryService
    } = useUdpSignaling();

    useEffect(() => {
        let isActive = true;

        if (isOfflineMode) {
            const getOfflineName = () => {
                const name = settingsService.get('offlineUserName');
                const code = settingsService.get('pagerCode');
                const fallback = 'مستخدم مجهول';
                
                if (name && name.trim()) return name;
                if (code && code.trim() && code !== 'غير محدد') return code;
                return fallback;
            };

            let currentName = getOfflineName();
            const deviceId = settingsService.get('fallbackDeviceId') || '';
            let currentPassword = settingsService.get('offlinePassword') || undefined;
            const useBackground = isOfflineMode;
            
            const start = async () => {
                const hasPermission = await discoveryService.requestPermissions();
                if (!hasPermission) console.warn("OFFLINE: Permissions not granted");
                await discoveryService.initSocket();
                
                if (isActive) {
                    startBroadcasting(currentName, deviceId, currentPassword, useBackground);
                    startDiscovery();
                    if (useBackground) {
                        backgroundService.startOfflineService();
                    }
                }
            };

            start();

            // Listen for settings changes to update broadcast dynamically
            const handleSettingsUpdate = (e: any) => {
                const { key, value } = e.detail;
                if (key === 'offlineUserName' || key === 'pagerCode') {
                    const n = settingsService.get('offlineUserName');
                    const c = settingsService.get('pagerCode');
                    const newName = (n && n.trim()) || (c && c.trim() && c !== 'غير محدد' ? c : '') || 'مستخدم مجهول';
                    
                    if (currentName !== newName) {
                        currentName = newName;
                        if (isActive) startBroadcasting(currentName, deviceId, currentPassword, useBackground);
                    }
                } else if (key === 'offlinePassword') {
                    const newPass = value || undefined;
                    if (currentPassword !== newPass) {
                        currentPassword = newPass;
                        if (isActive) startBroadcasting(currentName, deviceId, currentPassword, useBackground);
                    }
                }
            };
            window.addEventListener('app-settings-changed', handleSettingsUpdate as any);

            return () => {
                isActive = false;
                window.removeEventListener('app-settings-changed', handleSettingsUpdate as any);
                stopBroadcasting();
                stopDiscovery();
                backgroundService.stopOfflineService();
            };
        } else {
            stopBroadcasting();
            stopDiscovery();
            backgroundService.stopOfflineService();
            return () => { isActive = false; };
        }
    }, [isOfflineMode, startBroadcasting, stopBroadcasting, startDiscovery, stopDiscovery, discoveryService]);

    const [isConnected, setIsConnected] = useState(false);
    const [peerIP, setPeerIP] = useState<string | null>(null);
    const [callState, setCallState] = useState<CallState>('idle');
    const [callType, setCallType] = useState<CallType>(null);
    const [isPeerRinging, setIsPeerRinging] = useState(false);
    const [remotePeer, setRemotePeer] = useState<PeerState | null>(null);

    const [connectedPeerName, setConnectedPeerName] = useState<string | null>(null);

    const [sessionIntent, _setSessionIntent] = useState<string | null>(null);
    const sessionIntentRef = useRef<string | null>(null);
    const setSessionIntent = useCallback((intent: string | null) => {
        sessionIntentRef.current = intent;
        _setSessionIntent(intent);
    }, []);

    useEffect(() => {
        if (isConnected && !remotePeer) {
            const dp = discoveredPeers.find(p => p.ip === peerIP);
            let peerName = dp?.name || connectedPeerName;
            
            // If we have an incoming request, use that name as a last resort before generic
            if (!peerName && incomingRequestRef.current) {
                peerName = incomingRequestRef.current.name;
            }
            
            if (!peerName && sessionIntent?.startsWith('direct_audio')) {
                peerName = 'مستخدم متصل';
            }
            
            setRemotePeer({
                id: 'peer',
                name: peerName || 'مستخدم متصل',
                quality: 'Good',
                isMicOn: false,
                isCamOn: false
            });
        }
        if (!isConnected && remotePeer) {
            setRemotePeer(null);
            setConnectedPeerName(null);
        }
    }, [isConnected, remotePeer, discoveredPeers, peerIP, connectedPeerName, sessionIntent]);

    useEffect(() => {
        if (sessionIntent?.startsWith('direct_audio')) {
            setCallType('audio');
        }
    }, [sessionIntent]);

    const [incomingCallRequest, setIncomingCallRequest] = useState<CallType>(null);
    const [outgoingCallRequest, setOutgoingCallRequest] = useState<CallType>(null);
    const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
    const [connectionError, setConnectionError] = useState<string | null>(null);

    const isBackgroundRef = useRef(false);
    useEffect(() => {
        const appStateSubPromise = App.addListener('appStateChange', ({ isActive }) => {
            isBackgroundRef.current = !isActive;
        });
        return () => { appStateSubPromise.then(h => h.remove()); };
    }, []);

    const callStateRef = useRef<CallState>(callState);
    const callTypeRef = useRef<CallType>(callType);
    const isConnectedRef = useRef(isConnected);
    const peerIPRef = useRef<string | null>(peerIP);

    useEffect(() => { callStateRef.current = callState; }, [callState]);
    useEffect(() => { callTypeRef.current = callType; }, [callType]);
    useEffect(() => { isConnectedRef.current = isConnected; }, [isConnected]);
    useEffect(() => { peerIPRef.current = peerIP; }, [peerIP]);
    
    const roleRef = useRef<'host' | 'guest' | null>(null);
    const processedMsgIdsRef = useRef<Set<string>>(new Set());
    
    const lastPongRef = useRef<number>(Date.now());
    const cleanupRef = useRef<() => void>(() => {});
    const autoAcceptCallRef = useRef<boolean>(false);

    useEffect(() => {
        if (isOfflineMode) {
            // Optimization: If in a call or connecting, don't just set busy, 
            // but strongly consider throttling discovery to save battery.
            const isBusy = callState !== 'idle' || isConnected;
            discoveryService.setBusy(isBusy);
            
            if (isBusy && isDiscovering) {
                console.log("OFFLINE: Throttling discovery because session is active");
                // We don't stop it entirely to allow detecting peer drops, 
                // but discoveryService handles internal throttling when busy.
            }
        }
    }, [callState, isConnected, isOfflineMode, discoveryService, isDiscovering]);

    const {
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
        sessionIntent: connectionIntent,
        setSessionIntent: setInnerIntent
    } = useOfflineConnectionRequests(
        discoveryService,
        callStateRef,
        setCallState,
        isConnectedRef,
        peerIPRef,
        setPeerIP,
        startRingback,
        stopRingback,
        startAlarm,
        stopAlarm,
        () => cleanupRef.current(),
        autoAcceptCallRef,
        setConnectedPeerName,
        discoveredPeers
    );

    // Sync from inner hook
    useEffect(() => {
        if (connectionIntent && sessionIntent !== connectionIntent) {
            setSessionIntent(connectionIntent);
        }
    }, [connectionIntent, sessionIntent, setSessionIntent]);

    const handleSystemMessageRef = useRef<(msg: any) => Promise<void>>(null as any);
    const handleChatMessageRef = useRef<(msg: ChatMessage | ArrayBuffer) => void>(null as any);
    const [messages, setMessages] = useState<ChatMessage[]>([]);
    
    const handleChatMessageProxy = useCallback((msg: ChatMessage | ArrayBuffer) => {
        if (handleChatMessageRef.current) handleChatMessageRef.current(msg);
    }, []);

    const {
        dataChannelsRef,
        pendingAcksRef,
        sendData,
        sendReliableSignal,
        setupDataChannel,
        createAndSetupChannels,
        sendMessage,
        sendReaction,
        deleteMessage,
        editMessage,
        clearPendingAcks,
        processAck,
        getBufferedAmount
    } = useOfflineDataChannels(
        peerIPRef,
        roleRef,
        discoveryService,
        setIsConnected,
        isConnectedRef,
        setCallState,
        callStateRef,
        onPlaySound,
        handleSystemMessageRef,
        handleChatMessageProxy,
        () => cleanupRef.current(),
        setMessages
    );

    const [remoteStreamUpdateTrigger, setRemoteStreamUpdateTrigger] = useState(0);

    const onRemoteStream = useCallback((stream: MediaStream) => {
        console.log("OFFLINE: Remote onTrack event fired");
        setRemoteStream(stream);
        // Force a re-render trigger
        setRemoteStreamUpdateTrigger(prev => prev + 1);
    }, []);

    // Effect to handle inner-stream changes (tracks added/removed/unmuted)
    useEffect(() => {
        if (!remoteStream) return;

        const handleTrackEvent = () => {
            console.log("OFFLINE: Remote stream interaction detected, forcing re-render");
            setRemoteStreamUpdateTrigger(prev => prev + 1);
        };

        remoteStream.addEventListener('addtrack', handleTrackEvent);
        remoteStream.addEventListener('removetrack', handleTrackEvent);
        
        const tracks = remoteStream.getTracks();
        tracks.forEach(t => {
            t.onunmute = handleTrackEvent;
        });

        // Fallback check for tracks - throttled to 5 seconds to save battery
        const interval = setInterval(() => {
            if (remoteStream && remoteStream.getTracks().length > 0) {
                const hasLiveTracks = remoteStream.getTracks().some(t => t.readyState === 'live' && t.enabled);
                if (hasLiveTracks && remoteStreamUpdateTrigger === 0) {
                    setRemoteStreamUpdateTrigger(prev => prev + 1);
                }
            }
        }, 5000);

        return () => {
            remoteStream.removeEventListener('addtrack', handleTrackEvent);
            remoteStream.removeEventListener('removetrack', handleTrackEvent);
            tracks.forEach(t => {
                t.onunmute = null;
            });
            clearInterval(interval);
        };
    }, [remoteStream]);

    // Construct the actual stream used for rendering
    const memoizedRemoteStream = useMemo(() => {
        if (!remoteStream) return null;
        // Frequency of calling this memo is controlled by remoteStreamUpdateTrigger
        return new MediaStream(remoteStream.getTracks());
    }, [remoteStream, remoteStreamUpdateTrigger]);

    const {
        peerConnectionRef,
        candidateQueueRef,
        makingOfferRef,
        ignoreOfferRef,
        initPeer,
        createOfferUDP: rtcCreateOfferUDP,
        handleAnswer: rtcHandleAnswer,
        handleOfferUDP
    } = useOfflineWebRTC(
        localIP || '',
        peerIPRef,
        () => cleanupRef.current(),
        setupDataChannel,
        onRemoteStream
    );

    // Ensure remote stream is connected even if ontrack didn't fire (WebRTC reuse case)
    useEffect(() => {
        if (callState === 'active' && !remoteStream) {
            const pc = peerConnectionRef.current;
            if (pc) {
                const tracks = pc.getReceivers().map((r: any) => r.track).filter((t: any) => t);
                if (tracks.length > 0) {
                    console.log("OFFLINE: Found existing remote tracks in active call, setting remoteStream manually");
                    onRemoteStream(new MediaStream(tracks));
                }
            }
        }
    }, [callState, remoteStream, onRemoteStream, peerConnectionRef]);

    const createOfferUDP = useCallback(async () => {
        return await rtcCreateOfferUDP(createAndSetupChannels);
    }, [rtcCreateOfferUDP, createAndSetupChannels]);

    const { 
        handleChatMessage,
        clearMessages,
        lastReaction,
        fileTransferProgress,
        sendChatMessage: sendChatChunked
    } = useChat(onPlaySound, sendData, getBufferedAmount, roleRef, isBackgroundRef, [messages, setMessages], true);
    
    useEffect(() => { handleChatMessageRef.current = handleChatMessage; }, [handleChatMessage]);
    
    const {
        stream: localStream,
        setStream,
        activeTracksRef,
        isMicOn,
        setIsMicOn,
        isCamOn,
        setIsCamOn,
        isBackCamera,
        isSpeakerOn,
        getInitialStream,
        toggleAudio,
        toggleVideo,
        toggleSpeaker,
        stopAll: stopAllTracks,
        switchCamera: handleSwitchCamera,
        permissionError,
        setPermissionError,
        isMediaLoading,
        startKeepAlive,
        stopKeepAlive
    } = useMedia();

    // Background Keep-Alive
    useEffect(() => {
        if (callState === 'active' || callState === 'connecting' || callState === 'incoming') {
            startKeepAlive();
        } else {
            stopKeepAlive();
        }
    }, [callState, startKeepAlive, stopKeepAlive]);

    // Sync local media stream changes (like camera switches) to the active PeerConnection
    useEffect(() => {
        const pc = peerConnectionRef.current;
        if (pc && localStream && callState === 'active') {
            localStream.getTracks().forEach(track => {
                 const tr = pc.getTransceivers().find(tr => tr.receiver && tr.receiver.track && tr.receiver.track.kind === track.kind);
                 if (tr && tr.sender && tr.sender.track !== track) {
                     console.log(`OFFLINE: Replacing local ${track.kind} track in active call via transceiver match`);
                     tr.sender.replaceTrack(track).catch(e => console.error(e));
                 }
            });
        }
    }, [localStream, callState]);

    const lastCallActiveRef = useRef(false);
    useEffect(() => {
        if (callState === 'idle') {
            setRemotePeer(prev => {
                if (!prev) return prev;
                if (!prev.isMicOn && !prev.isCamOn) return prev;
                return { ...prev, isMicOn: false, isCamOn: false };
            });
        }

        if (callState === 'active' && isConnected) {
            if (sessionIntent && sessionIntent.startsWith('direct_audio')) {
                // Now that the call is accepted and active, switch to the call UI
                useAppStore.getState().setView(AppView.SESSION_ACTIVE);
            }

            const systemChannel = dataChannelsRef.current.get('system');
            
            // Only sync if channel is open
            if (systemChannel?.readyState === 'open') {
                if (!lastCallActiveRef.current) {
                    console.log("OFFLINE: Initial sync mic/cam state");
                    sendMessage(isMicOn ? 'MIC_ON' : 'MIC_OFF', MessageType.SIGNAL);
                    sendMessage(isCamOn ? 'CAM_ON' : 'CAM_OFF', MessageType.SIGNAL);
                    lastCallActiveRef.current = true;
                } else {
                    // Subsequent changes after active
                    sendMessage(isMicOn ? 'MIC_ON' : 'MIC_OFF', MessageType.SIGNAL);
                    sendMessage(isCamOn ? 'CAM_ON' : 'CAM_OFF', MessageType.SIGNAL);
                }
            }
        } else {
            lastCallActiveRef.current = false;
        }
    }, [callState, isConnected, isMicOn, isCamOn, sendMessage, dataChannelsRef]);

    // Workaround for updateStream expected by original callers
    const updateStream = useCallback(async (str: any) => { setStream(str); }, [setStream]);

    const preWarmMediaAdapter = useCallback(async (type: 'audio' | 'video') => {
        return getInitialStream(true, type === 'video'); // ALWAYS get audio
    }, [getInitialStream]);

    const {
        requestCall,
        acceptCallRequest,
        rejectCallRequest,
        endCall,
        cleanupCall,
        handleCallSignal
    } = useOfflineCall(
        setCallState,
        setCallType,
        setIsPeerRinging,
        setIncomingCallRequest,
        setOutgoingCallRequest,
        setIsMicOn,
        setIsCamOn,
        roleRef,
        peerConnectionRef,
        makingOfferRef,
        sendReliableSignal,
        sendData,
        initPeer,
        preWarmMediaAdapter,
        stopAllTracks,
        setStream,
        setRemoteStream,
        toggleAudio,
        toggleVideo,
        activeTracksRef,
        incomingCallRequest,
        outgoingCallRequest,
        callState,
        isPeerRinging,
        onPlaySound,
        onPlayRejection,
        startAlarm,
        stopAlarm,
        startRingback,
        stopRingback,
        localIP,
        peerIPRef,
        sendMessage
    );

    const cleanup = useCallback(() => {
        console.log("OFFLINE: Cleaning up session");

        const targetIP = peerIPRef.current;
        if (targetIP && (callStateRef.current === 'requesting' || callStateRef.current === 'connecting' || callStateRef.current === 'incoming' || callStateRef.current === 'calling')) {
            // Send cancellation multiple times to ensure delivery over UDP
            const sendCancel = () => discoveryService.sendSignal(targetIP, { type: 'connection_cancel' });
            sendCancel();
            setTimeout(sendCancel, 100);
            setTimeout(sendCancel, 300);
            setTimeout(sendCancel, 600);
        } else if (targetIP && isConnectedRef.current) {
            // Also send BYE reliably
            const sendBye = () => discoveryService.sendSignal(targetIP, { type: 'connection_bye' });
            sendBye();
            setTimeout(sendBye, 100);
            setTimeout(sendBye, 300);
        }

        clearPendingAcks();

        setSessionIntent(null);
        if (setInnerIntent) setInnerIntent(null);

        if (peerConnectionRef.current) {
            try { peerConnectionRef.current.close(); } catch (e) {}
        }
        dataChannelsRef.current.forEach(ch => {
            try { ch.close(); } catch(e) {}
        });
        dataChannelsRef.current.clear();
        candidateQueueRef.current = [];

        peerConnectionRef.current = null;
        setRemoteStream(null);
        clearMessages();
        
        callHasStartedRef.current = false;
        if (hasAutoRequestedRef) hasAutoRequestedRef.current = false;
        autoAcceptCallRef.current = false;

        setIsConnected(false);
        isConnectedRef.current = false;
        setRemotePeer(null);
        setIncomingRequest(null);
        incomingRequestRef.current = null;
        setPeerIP(null);
        peerIPRef.current = null;

        stopAlarm();
        backgroundService.cancelCallNotification();

        cleanupRequests();
        startDiscovery();
        cleanupCall();
    }, [clearMessages, cleanupCall, discoveryService, stopAlarm, startDiscovery, cleanupRequests, clearPendingAcks]);

    useEffect(() => { cleanupRef.current = cleanup; }, [cleanup]);

    const handleSystemMessage: (msg: any, ip?: string, autoAccept?: boolean) => Promise<void> = useCallback(async (msg: any, ip?: string, autoAccept?: boolean) => {
        if (msg.type === MessageType.SIGNAL) {
            if (roleRef.current && msg.sender === roleRef.current) return;

            if (msg.msgId) {
                if (processedMsgIdsRef.current.has(msg.msgId)) {
                    sendData(JSON.stringify({ type: MessageType.SIGNAL, content: 'ACK', ackId: msg.msgId }), 'system');
                    return;
                }
                const set = processedMsgIdsRef.current as any;
                set.add(msg.msgId);
                if (set.size > 100) set.delete(set.values().next().value);
            }

            if (msg.content === 'ACK' && msg.ackId) {
                processAck(msg.ackId);
                return;
            }

            if (msg.msgId) {
                sendData(JSON.stringify({ type: MessageType.SIGNAL, content: 'ACK', ackId: msg.msgId }), 'system');
            }

            if (msg.content === 'PING') {
                sendData(JSON.stringify({ type: MessageType.SIGNAL, content: 'PONG' }), 'system');
                return;
            } else if (msg.content === 'PONG') {
                lastPongRef.current = Date.now();
                return;
            }

            const callSignals = [
                'CALL_REQUEST', 'CALL_OFFER', 'RINGING', 'BUSY', 
                'CALL_ACCEPTED', 'CALL_CONFIRMED', 'CALL_REJECTED', 'CALL_ENDED', 
                'CALL_PING', 'CALL_PONG'
            ];
            if (callSignals.includes(msg.content)) {
                // Auto-accept call only if it was pre-accepted from a notification
                let shouldAutoAccept = autoAccept || autoAcceptCallRef.current || false;
                handleCallSignal(msg, shouldAutoAccept);
                return;
            }

            if (msg.content === 'RENEGOTIATE_OFFER') {
                const pc = peerConnectionRef.current;
                if (!pc) return;
                try {
                    const myIP = localIP || '0.0.0.0';
                    const remoteIP = peerIPRef.current || '0.0.0.0';
                    const isPolite = myIP < remoteIP;
                    const readyForOffer = !makingOfferRef.current && (pc.signalingState === 'stable' || pc.signalingState === 'have-local-offer');
                    const collision = !readyForOffer || pc.signalingState !== 'stable';
                    if (collision && !isPolite) {
                        ignoreOfferRef.current = true;
                        return;
                    }
                    ignoreOfferRef.current = false;
                    await pc.setRemoteDescription(new RTCSessionDescription(typeof msg.sdp === 'string' ? JSON.parse(msg.sdp) : msg.sdp));
                    const answer = await pc.createAnswer();
                    await pc.setLocalDescription(answer);
                    sendReliableSignal({ content: 'RENEGOTIATE_ANSWER', sdp: pc.localDescription });
                } catch(e) { }
            } else if (msg.content === 'RENEGOTIATE_ANSWER') {
                const pc = peerConnectionRef.current;
                if (!pc) return;
                try {
                    await pc.setRemoteDescription(new RTCSessionDescription(typeof msg.sdp === 'string' ? JSON.parse(msg.sdp) : msg.sdp));
                } catch(e) { }
            } else if (msg.content === 'CANDIDATE') {
                const pc = peerConnectionRef.current;
                if (!pc) return;
                try {
                    if (ignoreOfferRef.current) return;
                    if (pc.remoteDescription) {
                        await pc.addIceCandidate(new RTCIceCandidate(typeof msg.candidate === 'string' ? JSON.parse(msg.candidate) : msg.candidate));
                    } else {
                        candidateQueueRef.current.push(typeof msg.candidate === 'string' ? JSON.parse(msg.candidate) : msg.candidate);
                    }
                } catch(e) { }
            }

            if (msg.content === 'MIC_ON' || msg.content === 'MIC_OFF' || msg.content === 'CAM_ON' || msg.content === 'CAM_OFF') {
                setRemotePeer(prev => {
                    const p = prev || { id: 'peer', isMicOn: false, isCamOn: false, quality: 'Good' };
                    return {
                        ...p,
                        isMicOn: msg.content === 'MIC_ON' ? true : msg.content === 'MIC_OFF' ? false : p.isMicOn,
                        isCamOn: msg.content === 'CAM_ON' ? true : msg.content === 'CAM_OFF' ? false : p.isCamOn,
                    };
                });
            }
        }
    }, [sendData, sendReliableSignal, localIP, processAck, handleCallSignal]);

    handleSystemMessageRef.current = handleSystemMessage;

    const broadcastSignal = useCallback((signal: string) => {
        if (peerIPRef.current) {
            discoveryService.sendSignal(peerIPRef.current, { type: 'custom_signal', payload: signal });
        }
    }, [discoveryService]);

    useOfflineSignalHandler(
        discoveryService,
        callStateRef,
        isConnectedRef,
        peerIPRef,
        incomingRequestRef,
        recentlyRejectedRef,
        isSuppressedRef,
        isBackgroundRef,
        peerConnectionRef,
        candidateQueueRef,
        connReqIntervalRef,
        acceptTimeoutRef,
        acceptIntervalRef,
        setIncomingRequest,
        setCallState,
        setPeerIP,
        setConnectionError,
        startAlarm,
        stopAlarm,
        stopRingback,
        onPlayRejection,
        rejectConnectionRequest,
        acceptConnectionRequest,
        suppressRinging,
        acceptCallRequest,
        cleanup,
        createOfferUDP,
        handleOfferUDP,
        rtcHandleAnswer,
        handleSystemMessage,
        setSessionIntent,
        setView,
        autoAcceptCallRef,
        setConnectedPeerName
    );

    const wrappedToggleAudio = useCallback(async (enabled?: boolean) => {
        const stream = await toggleAudio(enabled);
        
        if (stream && peerConnectionRef.current && callState === 'active') {
            const pc = peerConnectionRef.current;
            stream.getAudioTracks().forEach((t: MediaStreamTrack) => {
                const tr = pc.getTransceivers().find((tr: RTCRtpTransceiver) => tr.receiver && tr.receiver.track && tr.receiver.track.kind === 'audio');
                if (tr && tr.sender) {
                    tr.sender.replaceTrack(t).catch(console.error);
                } else {
                    pc.addTrack(t, stream);
                    pc.createOffer().then((offer: RTCSessionDescriptionInit) => pc.setLocalDescription(offer))
                      .then(() => {
                          if (pc.localDescription) {
                              sendReliableSignal({ 
                                  content: 'RENEGOTIATE_OFFER', 
                                  sdp: { type: pc.localDescription.type as RTCSdpType, sdp: pc.localDescription.sdp || '' } 
                              });
                          }
                      })
                      .catch(console.error);
                }
            });
        }

        const newState = enabled !== undefined ? enabled : !isMicOn;
        sendMessage(newState ? 'MIC_ON' : 'MIC_OFF', MessageType.SIGNAL);
        return stream;
    }, [toggleAudio, sendMessage, isMicOn, callState, sendReliableSignal]);

    const wrappedSwitchCamera = useCallback(async () => {
        const stream = await handleSwitchCamera();
        if (stream && peerConnectionRef.current && callState === 'active') {
            const pc = peerConnectionRef.current;
            stream.getVideoTracks().forEach((t: MediaStreamTrack) => {
                const tr = pc.getTransceivers().find((tr: RTCRtpTransceiver) => tr.receiver && tr.receiver.track && tr.receiver.track.kind === 'video');
                if (tr && tr.sender) {
                    tr.sender.replaceTrack(t).catch(console.error);
                } else {
                    pc.addTrack(t, stream);
                    pc.createOffer().then((offer: RTCSessionDescriptionInit) => pc.setLocalDescription(offer))
                        .then(() => {
                            if (pc.localDescription) {
                                sendReliableSignal({ 
                                    content: 'RENEGOTIATE_OFFER', 
                                    sdp: { type: pc.localDescription.type as RTCSdpType, sdp: pc.localDescription.sdp || '' } 
                                });
                            }
                        })
                        .catch(console.error);
                }
            });
        }
    }, [handleSwitchCamera, callState, sendReliableSignal, peerConnectionRef]);

    const wrappedToggleVideo = useCallback(async (enabled?: boolean) => {
        const stream = await toggleVideo(enabled);
        
        if (stream && peerConnectionRef.current && callState === 'active') {
            const pc = peerConnectionRef.current;
            stream.getVideoTracks().forEach((t: MediaStreamTrack) => {
                const tr = pc.getTransceivers().find((tr: RTCRtpTransceiver) => tr.receiver && tr.receiver.track && tr.receiver.track.kind === 'video');
                if (tr && tr.sender) {
                    tr.sender.replaceTrack(t).catch(console.error);
                } else {
                    pc.addTrack(t, stream);
                    pc.createOffer().then((offer: RTCSessionDescriptionInit) => pc.setLocalDescription(offer))
                      .then(() => {
                          if (pc.localDescription) {
                              sendReliableSignal({ 
                                  content: 'RENEGOTIATE_OFFER', 
                                  sdp: { type: pc.localDescription.type as RTCSdpType, sdp: pc.localDescription.sdp || '' } 
                              });
                          }
                      })
                      .catch(console.error);
                }
            });
        }

        const newState = enabled !== undefined ? enabled : !isCamOn;
        sendMessage(newState ? 'CAM_ON' : 'CAM_OFF', MessageType.SIGNAL);
        return stream;
    }, [toggleVideo, sendMessage, isCamOn, callState, sendReliableSignal, peerConnectionRef]);

    const hasAutoRequestedRef = useRef(false);
    const callHasStartedRef = useRef(false);

    useEffect(() => {
        if (!isConnected) {
            hasAutoRequestedRef.current = false;
            callHasStartedRef.current = false;
        } else if (callState !== 'idle') {
            callHasStartedRef.current = true;
        }
    }, [isConnected, callState]);

    useEffect(() => {
        if (isConnected && sessionIntent === 'direct_audio_caller' && callState === 'idle' && !hasAutoRequestedRef.current) {
            console.log("OFFLINE: Auto-requesting direct audio call");
            hasAutoRequestedRef.current = true;
            setTimeout(() => {
                requestCall('audio');
            }, 400);
        } else if (isConnected && sessionIntent && sessionIntent.startsWith('direct_audio') && callState === 'idle' && callHasStartedRef.current) {
            // If the call returns to idle (ended or rejected) and it's a direct audio call, clean up everything
            console.log("OFFLINE: Direct audio call ended. Cleaning up session.");
            cleanup();
        }
    }, [isConnected, sessionIntent, requestCall, callState, cleanup]);

    return useMemo(() => ({
        isConnected,
        localIP,
        peerIP,
        isReconnecting: false,
        messages,
        sendMessage: (content: string | ArrayBuffer | File, type: MessageType = MessageType.TEXT, extra: any = {}) => {
            // Use chunked sender for files and voice messages to avoid WebRTC buffer limits
            if (content instanceof ArrayBuffer || content instanceof File || type === MessageType.FILE) {
                return sendChatChunked(content as any, type, extra);
            }
            return sendMessage(content as any, type, extra);
        },
        broadcastSignal,
        sendReaction,
        deleteMessage,
        editMessage,
        cleanup,
        lastReaction,
        fileTransferProgress,
        
        callState,
        callType,
        isMicOn,
        isCamOn,
        isBackCamera,
        isPeerRinging,
        localStream,
        remoteStream: memoizedRemoteStream,
        remotePeer,
        requestCall,
        acceptCallRequest,
        rejectCallRequest,
        endCall: () => {
            if (callState === 'calling' || callState === 'connecting') {
                // If we are calling or connecting, send cancellation
                if (peerIPRef.current) {
                    sendReliableSignal({ type: MessageType.SIGNAL, content: 'CALL_CANCELLED' }, 'system');
                    discoveryService.sendSignal(peerIPRef.current, { type: 'connection_cancel' });
                }
                // Hide UI immediately for better responsiveness
                setCallState('idle');
                callStateRef.current = 'idle'; // Update ref synchronously to prevent late signal processing
                setTimeout(() => cleanup(), 500); // Give it a moment to send via UDP
            } else if (callState === 'requesting') {
                // Caller cancelling before receiver accepts the connection
                if (peerIPRef.current) {
                    discoveryService.sendSignal(peerIPRef.current, { type: 'connection_cancel' });
                }
                setCallState('idle'); // Hide UI immediately
                callStateRef.current = 'idle'; // Update ref synchronously
                cleanup();
            } else if (callState === 'idle' && incomingRequestRef.current) {
                // Receiver cancelling the incoming session request
                if (incomingRequestRef.current.ip) {
                     discoveryService.sendSignal(incomingRequestRef.current.ip, { type: 'connection_reject' });
                }
                cleanup();
            } else {
                endCall();
            }
        },
        isSpeakerOn,
        toggleAudio: wrappedToggleAudio,
        toggleVideo: wrappedToggleVideo,
        toggleSpeaker,
        switchCamera: async () => { await wrappedSwitchCamera(); },
        flipCamera: async () => { await wrappedSwitchCamera(); },
        updateStream,
        permissionError,
        isMediaLoading,
        incomingCallRequest,
        outgoingCallRequest,
        appState: (isConnected ? 'active' : 'connecting_p2p') as AppSessionState,
        isRelayMode: callState === 'idle',
        isScreenSharing: false,
        toggleScreenShare: () => {},
        isAudioCall: callState !== 'idle' && callType === 'audio',
        isVideoCall: callState !== 'idle' && callType === 'video',
        
        discoveredPeers,
        incomingRequest,
        isBroadcasting,
        isDiscovering,
        startBroadcasting,
        stopBroadcasting,
        startDiscovery,
        stopDiscovery,
        scanSubnet,
        isScanningSubnet,
        requestConnection,
        acceptConnectionRequest,
        rejectConnectionRequest,
        suppressRinging,
        isSuppressed,
        connectionError,
        setConnectionError,
        sessionIntent,
        setSessionIntent,
        getDiagnostics: () => discoveryService.getLogs()
    }), [
        isConnected, localIP, peerIP, messages, sendMessage, broadcastSignal, sendReaction, deleteMessage, editMessage, cleanup, lastReaction, fileTransferProgress, callState, callType, isMicOn, isCamOn, isBackCamera, isPeerRinging, memoizedRemoteStream, remoteStreamUpdateTrigger, remotePeer, localStream, requestCall, acceptCallRequest, rejectCallRequest, suppressRinging, isSuppressed, endCall, toggleAudio, toggleVideo, handleSwitchCamera, updateStream, discoveredPeers, incomingRequest, connectionError, setConnectionError, sessionIntent, setSessionIntent, isBroadcasting, isDiscovering, startBroadcasting, stopBroadcasting, startDiscovery, stopDiscovery, scanSubnet, isScanningSubnet, requestConnection, acceptConnectionRequest, rejectConnectionRequest, discoveryService, isSpeakerOn, toggleSpeaker, isMediaLoading, permissionError, setPermissionError, incomingCallRequest, outgoingCallRequest
    ]);
};
