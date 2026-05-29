import { useCallback } from 'react';
import { MessageType, PeerState } from '../../types';
import { TEXTS } from '../../constants';
import { settingsService } from '../../services/SettingsService';

interface UseSessionProtocolProps {
    webrtcRef: React.MutableRefObject<any>;
    signaling: any;
    dispatch: React.Dispatch<any>;
    appStateRef: React.MutableRefObject<string>;
    roleRef: React.MutableRefObject<'host' | 'guest' | null>;
    sessionIdRef: React.MutableRefObject<string | null>;
    isHandshakeCompleteRef: React.MutableRefObject<boolean>;
    isCalling: boolean;
    outgoingCallRequest: 'audio' | 'video' | null;
    onUnlockAudio: () => Promise<void>;
    startHeartbeat: () => void;
    handleHeartbeat: (type: 'PING' | 'PONG') => void;
    handleChatMessage: (msg: any) => void;
    handleCallSignal: (msg: any) => void;
    sendData: (data: string | ArrayBuffer, channel?: string) => void;
    cleanup: (deleteFromFirebase?: boolean, keepError?: boolean) => void;
}

export const useSessionProtocol = ({
    webrtcRef,
    signaling,
    dispatch,
    appStateRef,
    roleRef,
    sessionIdRef,
    isHandshakeCompleteRef,
    isCalling,
    outgoingCallRequest,
    onUnlockAudio,
    startHeartbeat,
    handleHeartbeat,
    handleChatMessage,
    handleCallSignal,
    sendData,
    cleanup
}: UseSessionProtocolProps) => {
    
    const handleIncomingMessage = useCallback((msg: any) => {
        // Ignore messages sent by me (relevant for Relay fallback)
        if (msg.sender === roleRef.current) {
            return;
        }

        // Heartbeat Logic
        if (msg.type === 'HEARTBEAT_PING') {
            handleHeartbeat('PING');
            return;
        }
        if (msg.type === 'HEARTBEAT_PONG') {
            handleHeartbeat('PONG');
            return;
        }

        // Handshake Logic
        if (msg.type === 'PING') {
            if (msg.peerName) {
                dispatch({ type: 'UPDATE_PEER_SIGNAL', payload: { name: msg.peerName } });
            }
            // Only respond to PING if we are in a state that expects a handshake
            if (appStateRef.current !== 'active' && appStateRef.current !== 'connecting_p2p' && appStateRef.current !== 'incoming_call') {
                 console.log("SESSION: Received PING but in wrong state (" + appStateRef.current + "). Ignoring.");
                 return;
            }

            console.log("SESSION: Received PING. Sending PONG and completing handshake.");
            webrtcRef.current.sendMessage(JSON.stringify({ 
                type: 'PONG', 
                id: 'sys', 
                content: 'pong', 
                sender: roleRef.current || 'sys', 
                peerName: settingsService.get('offlineUserName') || settingsService.get('pagerCode') || undefined,
                timestamp: Date.now() 
            }), 'system');
            
            // Handshake complete
            if (!isHandshakeCompleteRef.current) {
                isHandshakeCompleteRef.current = true;
                onUnlockAudio();
                startHeartbeat();
                
                // Only transition to active if we are already in a state that expects it
                // For Guest: they transition when status becomes 'connected' in useSessionGuest
                // For Host: they transition when they click 'Accept' in useSessionHost
                if (appStateRef.current === 'connecting_p2p') {
                    dispatch({ type: 'SET_APP_STATE', payload: 'active' });
                }
                
                if (roleRef.current === 'host') {
                    signaling.cancelDisconnectHandler();
                }
            }
            return;
        }
        if (msg.type === 'PONG') {
            if (msg.peerName) {
                dispatch({ type: 'UPDATE_PEER_SIGNAL', payload: { name: msg.peerName } });
            }
            console.log("SESSION: Received PONG. Handshake Complete.");
            if (!isHandshakeCompleteRef.current) {
                isHandshakeCompleteRef.current = true;
                onUnlockAudio();
                startHeartbeat(); // Start monitoring connection quality
                
                if (appStateRef.current === 'connecting_p2p') {
                    dispatch({ type: 'SET_APP_STATE', payload: 'active' });
                }
                
                if (roleRef.current === 'host') {
                    signaling.cancelDisconnectHandler();
                }
            }
            return;
        }

        if (msg.type === 'BYE') {
            console.log("SESSION: Received BYE signal from peer.");
            dispatch({ type: 'SET_ERROR', payload: TEXTS.SESSION.SESSION_ENDED });
            cleanup(false, true);
            return;
        }

        if (msg.type === MessageType.SIGNAL) {
            const updates: Partial<PeerState> = {};
            if (msg.content === 'MIC_ON') updates.isMicOn = true;
            if (msg.content === 'MIC_OFF') updates.isMicOn = false;
            if (msg.content === 'CAM_ON') updates.isCamOn = true;
            if (msg.content === 'CAM_OFF') updates.isCamOn = false;
            
            if (['CALL_REQUEST', 'RINGING', 'BUSY', 'CALL_ACCEPTED', 'CALL_CONFIRMED', 'CALL_REJECTED', 'CALL_ENDED', 'CALL_PING', 'CALL_PONG'].includes(msg.content)) {
                handleCallSignal(msg);
            }

            if (Object.keys(updates).length > 0) {
                dispatch({ type: 'UPDATE_PEER_SIGNAL', payload: updates });
            }
            return;
        }

        // Delegate Chat Messages
        handleChatMessage(msg);

    }, [cleanup, handleChatMessage, handleCallSignal, onUnlockAudio, handleHeartbeat, startHeartbeat, dispatch, appStateRef, webrtcRef, roleRef, sessionIdRef, isHandshakeCompleteRef, signaling, outgoingCallRequest, isCalling]);

    return { handleIncomingMessage };
};
