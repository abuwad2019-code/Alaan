import { useCallback } from 'react';
import { MessageType } from '../../types';

interface UseSessionActionsProps {
    sendChatMessage: (content: string | ArrayBuffer | File, type: MessageType, extra: any) => void;
    setMessages: React.Dispatch<React.SetStateAction<any[]>>;
    sendData: (data: string | ArrayBuffer, channel?: string) => void;
    webrtcRef: React.MutableRefObject<any>;
    dispatch: React.Dispatch<any>;
    onUnlockAudio: () => Promise<void>;
    startHeartbeat: () => void;
    appStateRef: React.MutableRefObject<string>;
    sessionIdRef: React.MutableRefObject<string | null>;
    roleRef: React.MutableRefObject<'host' | 'guest' | null>;
    signaling: any;
    cleanup: (deleteFromFirebase?: boolean, keepError?: boolean) => void;
    isDataChannelOpen: boolean;
    incomingCallRequest: 'audio' | 'video' | null;
    checkHardware: () => Promise<{ hasMic: boolean; hasCam: boolean }>;
}

export const useSessionActions = ({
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
    incomingCallRequest,
    checkHardware
}: UseSessionActionsProps) => {

    const sendMessage = useCallback((content: string | ArrayBuffer | File, type: MessageType = MessageType.TEXT, extra: any = {}) => {
        sendChatMessage(content, type, extra);
    }, [sendChatMessage]);

    const broadcastSignal = useCallback((signal: string) => {
        sendMessage(signal, MessageType.SIGNAL);
    }, [sendMessage]);

    const sendReaction = useCallback((emoji: string) => {
        sendMessage(emoji, MessageType.REACTION);
    }, [sendMessage]);

    const deleteMessage = useCallback((id: string) => {
        let isMe = false;
        setMessages(prev => {
            const msg = prev.find(m => m.id === id);
            if (msg) {
                isMe = msg.sender === 'me';
                if (msg.type === MessageType.FILE && typeof msg.content === 'string' && msg.content.startsWith('blob:')) {
                    URL.revokeObjectURL(msg.content);
                }
            }
            return prev.map(m => m.id === id ? { ...m, isDeleted: true, deletedBy: 'me' } : m);
        });
        if (isMe) {
            sendData(JSON.stringify({
                type: MessageType.DELETE,
                id: Date.now().toString(),
                content: id,
                sender: 'me',
                timestamp: Date.now()
            }), 'chat');
        }
    }, [setMessages, sendData]);

    const editMessage = useCallback((id: string, newContent: string) => {
        setMessages(prev => prev.map(m => m.id === id ? { ...m, content: newContent, isEdited: true } : m));
        sendData(JSON.stringify({
            type: MessageType.EDIT,
            id: Date.now().toString(),
            content: JSON.stringify({ id, newContent }),
            sender: 'me',
            timestamp: Date.now()
        }), 'chat');
    }, [setMessages, sendData]);

    const updateStream = useCallback(async (stream: MediaStream) => {
        if (webrtcRef.current) {
            await webrtcRef.current.updateStream(stream);
        }
    }, [webrtcRef]);

    const skipToChat = useCallback(() => {
        if (appStateRef.current === 'connecting_p2p' || appStateRef.current === 'waiting_for_host') {
            console.log("SESSION: User skipped to chat (Relay Mode).");
            dispatch({ type: 'SET_APP_STATE', payload: 'active' });
            dispatch({ type: 'SET_RELAY_MODE', payload: true });
            onUnlockAudio();
            startHeartbeat();
        }
    }, [dispatch, onUnlockAudio, startHeartbeat, appStateRef]);

    const endSession = useCallback(async (callback?: () => void) => {
        console.log("SESSION: Ending session manually...", { state: appStateRef.current, role: roleRef.current });
        
        // Capture context before any cleanup
        const targetSessionId = sessionIdRef.current;
        const currentRole = roleRef.current;
        const currentState = appStateRef.current;

        // 1. If we are just idle or host is waiting for guest
        if (currentState === 'idle' || (currentRole === 'host' && currentState === 'waiting_for_guest')) {
            // If guest is idle but has a sessionId, they are likely "processing"
            if (currentRole === 'guest' && targetSessionId) {
                await signaling.withdrawJoinRequest(targetSessionId).catch((e: any) => console.warn("Withdraw failed", e));
            }
            cleanup(currentRole === 'host', false);
            if (callback) callback();
            return;
        }

        // 2. If Guest is waiting for host or connecting, just withdraw
        if (currentRole === 'guest' && (currentState === 'waiting_for_host' || currentState === 'connecting_p2p')) {
            console.log("GUEST: Withdrawing join request...");
            if (targetSessionId) {
                await signaling.withdrawJoinRequest(targetSessionId).catch((e: any) => console.warn("Withdraw failed", e));
            }
            cleanup(false, false);
            if (callback) callback();
            return;
        }

        // 3. For active sessions, send BYE and set status to ended
        if (webrtcRef.current && isDataChannelOpen) {
             try {
                 webrtcRef.current.sendMessage(JSON.stringify({ type: 'BYE', id: 'sys', content: 'bye', sender: 'sys', timestamp: Date.now() }), 'system');
             } catch (e) { console.warn("Failed to send BYE signal", e); }
        }

        if (targetSessionId && signaling) {
             try {
                 // Try to set ended status for active sessions
                 await signaling.updateStatus('ended').catch((e: any) => console.warn("Failed to set ended status", e));
             } catch (e) { console.warn("Failed to update status to ended", e); }
        }

        // Wait a bit for the status update to propagate, then delete forcefully
        await new Promise<void>(resolve => {
            setTimeout(async () => {
                // Force delete using the captured ID for both host and guest
                if (targetSessionId) {
                    console.log("SESSION: Force deleting session node:", targetSessionId);
                    await signaling.deleteSession(targetSessionId).catch((e: any) => console.error("Force delete failed", e));
                }
                cleanup(currentRole === 'host', false);
                if (callback) callback();
                resolve();
            }, 300);
        });
    }, [cleanup, isDataChannelOpen, signaling, appStateRef, webrtcRef, sessionIdRef, roleRef]);

    return {
        sendMessage,
        broadcastSignal,
        sendReaction,
        deleteMessage,
        editMessage,
        updateStream,
        skipToChat,
        endSession
    };
};
