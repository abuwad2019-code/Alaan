import { useRef, useCallback, MutableRefObject, Dispatch, SetStateAction } from 'react';
import { ChatMessage, MessageType, CallState } from '../../types';

export const useOfflineDataChannels = (
    peerIPRef: MutableRefObject<string | null>,
    roleRef: MutableRefObject<'host' | 'guest' | null>,
    discoveryService: any,
    setIsConnected: (connected: boolean) => void,
    isConnectedRef: MutableRefObject<boolean>,
    setCallState: (state: CallState) => void,
    callStateRef: MutableRefObject<CallState>,
    onPlaySound: (type: 'msg' | 'sent') => void,
    handleSystemMessageRef: MutableRefObject<(msg: any) => Promise<void>>,
    handleChatMessage: (msg: ChatMessage | ArrayBuffer) => void,
    cleanup: () => void,
    setMessages: Dispatch<SetStateAction<ChatMessage[]>>
) => {
    const dataChannelsRef = useRef<Map<string, RTCDataChannel>>(new Map());
    const pendingAcksRef = useRef<Map<string, { signal: any, channel: string, retries: number, timer: NodeJS.Timeout }>>(new Map());

    const sendData = useCallback((data: string | ArrayBuffer, channelLabel: string = 'chat') => {
        const channel = dataChannelsRef.current.get(channelLabel);
        if (channel && channel.readyState === 'open') {
            channel.send(data as any);
        } else {
            console.warn(`OFFLINE: Channel ${channelLabel} not open or not found`);
        }
    }, []);

    const sendReliableSignal = useCallback((signal: any, channelLabel: string = 'system') => {
        const msgId = Math.random().toString(36).substring(7);
        const signalWithId = { ...signal, msgId, sender: roleRef.current };
        
        const attemptSend = (retries: number) => {
            if (retries >= 5) {
                console.warn(`[RELIABLE] Failed to send signal ${signal.content || signal.type} after 5 attempts.`);
                const pending = pendingAcksRef.current.get(msgId);
                if (pending) {
                    clearTimeout(pending.timer);
                    pendingAcksRef.current.delete(msgId);
                }
                return;
            }
            
            if (['CALL_REQUEST', 'CALL_CANCELLED', 'CALL_ACCEPTED', 'CALL_CONFIRMED', 'CALL_REJECTED', 'CALL_ENDED', 'RINGING', 'BUSY'].includes(signal.content) && peerIPRef.current) {
                discoveryService.sendSignal(peerIPRef.current, { type: 'call_signal', payload: signalWithId });
            }

            sendData(JSON.stringify(signalWithId), channelLabel);
            
            const timer = setTimeout(() => {
                attemptSend(retries + 1);
            }, 2000);
            
            pendingAcksRef.current.set(msgId, { signal, channel: channelLabel, retries, timer });
        };
        
        attemptSend(0);
    }, [sendData, discoveryService, peerIPRef, roleRef]);

    const setupDataChannel = useCallback((channel: RTCDataChannel) => {
        channel.binaryType = 'arraybuffer';
        channel.onopen = () => {
            console.log(`OFFLINE: Data channel ${channel.label} opened`);
            if (channel.label === 'chat') {
                setIsConnected(true);
                isConnectedRef.current = true;
                setCallState('idle'); 
                callStateRef.current = 'idle';
                onPlaySound('msg'); 
                
                setTimeout(() => {
                    sendData(JSON.stringify({ type: MessageType.SIGNAL, content: 'PONG' }), 'system');
                }, 500);
            }
        };
        
        channel.onmessage = async (event) => {
            const data = event.data;
            
            if (channel.label === 'system' && typeof data === 'string') {
                try {
                    const msg = JSON.parse(data);
                    await handleSystemMessageRef.current(msg);
                } catch (e) {
                    console.error("System message error", e);
                }
                return;
            }

            if (channel.label === 'chat' || channel.label === 'files') {
                if (data instanceof ArrayBuffer) {
                    handleChatMessage(data);
                    return;
                }

                try {
                    const msg = JSON.parse(data) as ChatMessage;
                    if (msg.type === MessageType.BYE) {
                        cleanup();
                        return;
                    }
                    handleChatMessage(msg);
                } catch(e) {
                    console.error("OFFLINE: Failed to parse message", e);
                }
            }
        };
        
        channel.onclose = () => {
            if (channel.label === 'chat') cleanup();
        };
        dataChannelsRef.current.set(channel.label, channel);
    }, [handleSystemMessageRef, handleChatMessage, cleanup, onPlaySound, setIsConnected, isConnectedRef, setCallState, callStateRef, sendData]);

    const createAndSetupChannels = useCallback((pc: RTCPeerConnection) => {
        setupDataChannel(pc.createDataChannel("system"));
        setupDataChannel(pc.createDataChannel("chat"));
        setupDataChannel(pc.createDataChannel("files"));
    }, [setupDataChannel]);

    const sendChatMessage = useCallback((msgContent: string | ArrayBuffer | File, msgType: MessageType = MessageType.TEXT, extra: any = {}) => {
        if (msgContent instanceof ArrayBuffer) {
            sendData(msgContent, 'files');
            return;
        }

        const newMsg: ChatMessage = {
            id: Date.now().toString(),
            sender: 'me',
            content: typeof msgContent === 'string' ? msgContent : '',
            type: msgType,
            timestamp: Date.now(),
            ...extra
        };

        if (msgType !== MessageType.REACTION) {
            setMessages(prev => [...prev, newMsg]);
            onPlaySound('sent');
        }
        
        sendData(JSON.stringify(newMsg), 'chat');

        if (msgType === MessageType.SYSTEM && typeof msgContent === 'string' && msgContent.includes('تم إنهاء المكالمة')) {
            setTimeout(() => {
                setMessages(prev => prev.filter(m => m.id !== newMsg.id));
            }, 3000);
        }
    }, [sendData, setMessages, onPlaySound]);

    const sendMessage = useCallback((msgContent: string | ArrayBuffer | File, msgType: MessageType = MessageType.TEXT, extra: any = {}) => {
        if (msgType === MessageType.SIGNAL) {
            sendData(JSON.stringify({ 
                type: MessageType.SIGNAL, 
                content: msgContent,
                ...extra 
            }), 'system');
            return;
        }
        sendChatMessage(msgContent, msgType, extra);
    }, [sendChatMessage, sendData]);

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

    const clearPendingAcks = useCallback(() => {
        pendingAcksRef.current.forEach(ack => clearTimeout(ack.timer));
        pendingAcksRef.current.clear();
    }, []);

    const processAck = useCallback((ackId: string) => {
        const pending = pendingAcksRef.current.get(ackId);
        if (pending) {
            clearTimeout(pending.timer);
            pendingAcksRef.current.delete(ackId);
        }
    }, []);

    const getBufferedAmount = useCallback((channelLabel: string = 'chat') => {
        const channel = dataChannelsRef.current.get(channelLabel);
        if (!channel) return -1;
        if (channel.readyState !== 'open') return -1;
        return channel.bufferedAmount;
    }, []);

    return {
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
    };
};
