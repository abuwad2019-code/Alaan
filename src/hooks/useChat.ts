import { useState, useRef, useCallback } from 'react';
import { ChatMessage, MessageType } from '../types';
import { settingsService } from '../services/SettingsService';
import { NativeUdp } from '../services/NativeUdp';
import { keyExchangeService } from '../services/KeyExchangeService';

export const useChat = (
    onPlaySound: (type: 'msg' | 'sent') => void,
    sendData: (data: string | ArrayBuffer, channel?: string) => void,
    getBufferedAmount: (channel?: string) => number,
    roleRef: React.MutableRefObject<'host' | 'guest' | null>,
    isBackgroundRef: React.MutableRefObject<boolean>,
    externalMessagesState?: [ChatMessage[], React.Dispatch<React.SetStateAction<ChatMessage[]>>],
    isOfflineMode: boolean = false
) => {
    const internalMessagesState = useState<ChatMessage[]>([]);
    const [messages, setMessages] = externalMessagesState || internalMessagesState;
    const [lastReaction, setLastReaction] = useState<{ emoji: string, timestamp: number } | null>(null);
    const [fileTransferProgress, setFileTransferProgress] = useState<Record<string, { progress: number, direction: 'incoming' | 'outgoing', fileName: string }>>({});
    const incomingFilesRef = useRef<Record<string, { metadata: any, chunks: Blob[], totalChunks: number, receivedChunks: number, partialUrls?: string[] }>>({});

    const handleChatMessage = useCallback((msgData: ChatMessage | ArrayBuffer) => {
        if (msgData instanceof ArrayBuffer) {
            // Handle Binary Chunk
            const view = new DataView(msgData);
            const idLen = view.getUint8(0);
            const decoder = new TextDecoder();
            const fileId = decoder.decode(new Uint8Array(msgData, 1, idLen));
            const chunkIndex = view.getUint32(1 + idLen);
            const chunkData = msgData.slice(1 + idLen + 4);

            const fileData = incomingFilesRef.current[fileId];
            if (fileData) {
                // Prevent duplicate chunks from inflating the count
                if (!fileData.chunks[chunkIndex]) {
                    fileData.chunks[chunkIndex] = new Blob([chunkData]);
                    fileData.receivedChunks++;
                } else {
                    return; // Ignore duplicate
                }
                
                const progress = Math.round((fileData.receivedChunks / fileData.totalChunks) * 100);
                if (progress % 5 === 0 || progress === 100) {
                    setFileTransferProgress(prev => ({
                        ...prev,
                        [fileId]: { ...prev[fileId], progress }
                    }));
                }

                // Watch while downloading for videos
                const isVideo = fileData.metadata.fileType?.startsWith('video/');
                if (isVideo && fileData.receivedChunks % 20 === 0) {
                    // Create a partial blob from chunks received so far (in order from start)
                    const contiguousChunks: Blob[] = [];
                    for (let i = 0; i < fileData.totalChunks; i++) {
                        if (fileData.chunks[i]) contiguousChunks.push(fileData.chunks[i]);
                        else break; // Stop at first missing chunk for reliable playback
                    }
                    
                    if (contiguousChunks.length > 0) {
                        const partialBlob = new Blob(contiguousChunks, { type: fileData.metadata.fileType });
                        const partialUrl = URL.createObjectURL(partialBlob);
                        
                        setMessages(prev => prev.map(m => {
                            if (m.id === fileId) {
                                if (m.content && typeof m.content === 'string' && m.content.startsWith('blob:')) {
                                    // We don't revoke here immediately to avoid flickering if the video is playing
                                    // But we should track it to revoke later
                                }
                                return { ...m, content: partialUrl };
                            }
                            return m;
                        }));
                        
                        // Track URLs to revoke later
                        if (!fileData.partialUrls) fileData.partialUrls = [];
                        fileData.partialUrls.push(partialUrl);
                    }
                }

                // Check if all chunks received
                if (fileData.receivedChunks === fileData.totalChunks) {
                    // Reassemble file
                    const blob = new Blob(fileData.chunks, { type: fileData.metadata.fileType });
                    const result = URL.createObjectURL(blob);
                    
                    setMessages(prev => prev.map(m => {
                        if (m.id === fileId) {
                            return { ...m, content: result, status: 'read' };
                        }
                        return m;
                    }));

                    onPlaySound('msg');
                    
                    // Cleanup partial URLs
                    if (fileData.partialUrls) {
                        fileData.partialUrls.forEach(url => {
                            // Delay revocation slightly to ensure the player has switched to the new URL
                            setTimeout(() => URL.revokeObjectURL(url), 2000);
                        });
                    }
                    
                    delete incomingFilesRef.current[fileId];
                    
                    setFileTransferProgress(prev => {
                        const newState = { ...prev };
                        delete newState[fileId];
                        return newState;
                    });

                    sendData(JSON.stringify({ 
                        type: MessageType.DELIVERY_ACK, 
                        id: Date.now().toString(), 
                        content: fileId, 
                        sender: 'me', 
                        timestamp: Date.now() 
                    }), 'chat');
                }
            }
            return;
        }

        // Handle JSON Message
        const msg = msgData;

        // Ignore messages sent by me (relevant for Relay fallback)
        if (roleRef.current && msg.sender === roleRef.current) {
            return;
        }

        // Delivery Acknowledgement
        if (msg.type === MessageType.DELIVERY_ACK) {
            setMessages(prev => prev.map(m => m.id === msg.content ? { ...m, status: 'delivered' } : m));
            return;
        }

        if (msg.type === MessageType.DELETE) {
            setMessages(prev => {
                const deletedMsg = prev.find(m => m.id === msg.content);
                if (deletedMsg && deletedMsg.type === MessageType.FILE && typeof deletedMsg.content === 'string' && deletedMsg.content.startsWith('blob:')) {
                    URL.revokeObjectURL(deletedMsg.content);
                }
                return prev.map(m => m.id === msg.content ? { ...m, isDeleted: true, deletedBy: 'peer' } : m);
            });
            return;
        }

        if (msg.type === MessageType.EDIT) {
            try {
                const { id, newContent } = JSON.parse(msg.content);
                setMessages(prev => prev.map(m => m.id === id ? { ...m, content: newContent, isEdited: true } : m));
            } catch (e) {
                console.error("Failed to parse edit message", e);
            }
            return;
        }

        // File Transfer Logic (Start/End)
        if (msg.type === MessageType.FILE_START && msg.fileId) {
            incomingFilesRef.current[msg.fileId] = { 
                metadata: msg, 
                chunks: [], 
                totalChunks: msg.totalChunks || 0,
                receivedChunks: 0,
                partialUrls: []
            };
            
            // Add placeholder message immediately for "watch while downloading"
            const placeholderMsg: ChatMessage = {
                ...msg,
                id: msg.fileId,
                type: MessageType.FILE,
                content: '', // Will be updated with partial blobs
                sender: 'peer',
                status: 'pending',
                timestamp: msg.timestamp || Date.now()
            };
            setMessages(prev => [...prev, placeholderMsg]);

            setFileTransferProgress(prev => ({
                ...prev,
                [msg.fileId as string]: { progress: 0, direction: 'incoming', fileName: msg.fileName || 'ملف' }
            }));
            return;
        }

        if (msg.type === MessageType.TEXT || msg.type === MessageType.SYSTEM) {
            // Decrypt the content if it's potentially encrypted
            const processMessage = async () => {
                let displayContent = msg.content;
                if (msg.type === MessageType.TEXT) {
                    displayContent = await keyExchangeService.decrypt(msg.content);
                }

                setMessages(prev => [...prev, { ...msg, content: displayContent, sender: msg.type === MessageType.SYSTEM ? 'system' : 'peer' }]);
                if (msg.type === MessageType.TEXT) {
                    onPlaySound('msg');
                    
                    // Show background notification if enabled
                    if (isBackgroundRef.current && settingsService.get('showChatPreview')) {
                        NativeUdp.showChatNotification({
                            title: 'رسالة جديدة',
                            body: displayContent
                        });
                    }
                }
                
                if (msg.type === MessageType.SYSTEM && typeof displayContent === 'string' && displayContent.includes('تم إنهاء المكالمة')) {
                    setTimeout(() => {
                        setMessages(prev => prev.filter(m => m.id !== msg.id));
                    }, 3000);
                }

                if (msg.type === MessageType.TEXT) {
                    sendData(JSON.stringify({ 
                        type: MessageType.DELIVERY_ACK, 
                        id: Date.now().toString(), 
                        content: msg.id, 
                        sender: 'me', 
                        timestamp: Date.now() 
                    }), 'chat');
                }
            };
            processMessage();
        } else if (msg.type === MessageType.REACTION) {
            setLastReaction({ emoji: msg.content, timestamp: Date.now() });
        }
    }, [onPlaySound, sendData]);

    const sendChatMessage = useCallback(async (content: string | ArrayBuffer | File, type: MessageType = MessageType.TEXT, extra: any = {}) => {
        const msgId = Date.now().toString();
        const timestamp = Date.now();

        if (type === MessageType.FILE && (content instanceof ArrayBuffer || content instanceof File)) {
            const CHUNK_SIZE = isOfflineMode ? 256 * 1024 : 16 * 1024; // 256KB chunks for high performance offline transfers, 16KB for online
            const byteLength = content instanceof File ? content.size : content.byteLength;
            const totalChunks = Math.ceil(byteLength / CHUNK_SIZE);
            
            // Add to local messages immediately (using a placeholder or DataURL for preview)
            const blob = content instanceof File ? content : new Blob([content], { type: extra.fileType });
            const dataUrl = URL.createObjectURL(blob);
            const msg: ChatMessage = {
                id: msgId,
                type,
                sender: 'me',
                content: dataUrl,
                timestamp,
                status: 'pending',
                ...extra
            };
            setMessages(prev => [...prev, msg]);
            
            onPlaySound('sent');

            setFileTransferProgress(prev => ({
                ...prev,
                [msgId]: { progress: 0, direction: 'outgoing', fileName: extra.fileName }
            }));

            try {
                // 1. Send FILE_START (JSON)
                sendData(JSON.stringify({
                    type: MessageType.FILE_START,
                    fileId: msgId,
                    fileName: extra.fileName,
                    fileSize: extra.fileSize,
                    fileType: extra.fileType,
                    totalChunks,
                    sender: 'me',
                    timestamp
                }), 'files');

                // 2. Send Binary Chunks
                const MAX_BUFFERED_AMOUNT = 1024 * 1024; // 1MB buffer limit
                const encoder = new TextEncoder();
                const fileIdBytes = encoder.encode(msgId);
                const idLen = fileIdBytes.length;

                for (let i = 0; i < totalChunks; i++) {
                    let buffered = getBufferedAmount('files');
                    if (buffered === -1) throw new Error("Channel closed");
                    while (buffered > MAX_BUFFERED_AMOUNT) {
                        await new Promise(resolve => setTimeout(resolve, 50));
                        buffered = getBufferedAmount('files');
                        if (buffered === -1) throw new Error("Channel closed");
                    }

                    const start = i * CHUNK_SIZE;
                    const end = Math.min(start + CHUNK_SIZE, byteLength);
                    
                    let chunk: ArrayBuffer;
                    if (content instanceof File) {
                        chunk = await content.slice(start, end).arrayBuffer();
                    } else {
                        chunk = content.slice(start, end);
                    }

                    // Create binary packet: [ID_LEN (1), ID (ID_LEN), INDEX (4), DATA]
                    const packet = new ArrayBuffer(1 + idLen + 4 + chunk.byteLength);
                    const view = new DataView(packet);
                    view.setUint8(0, idLen);
                    new Uint8Array(packet, 1, idLen).set(fileIdBytes);
                    view.setUint32(1 + idLen, i);
                    new Uint8Array(packet, 1 + idLen + 4).set(new Uint8Array(chunk));

                    sendData(packet, 'files');
                    
                    // Small yield to keep UI and other signals flowing (less frequent offline for maximizing throughput)
                    const yieldInterval = isOfflineMode ? 64 : 20;
                    if (i % yieldInterval === 0) {
                        await new Promise(resolve => setTimeout(resolve, 0));
                    }
                    
                    const progress = Math.round(((i + 1) / totalChunks) * 100);
                    if (progress % 5 === 0 || progress === 100) {
                         setFileTransferProgress(prev => ({
                            ...prev,
                            [msgId]: { ...prev[msgId], progress }
                        }));
                        if (extra.onProgress) extra.onProgress(progress);
                    }
                }

                // Update status
                setMessages(prev => prev.map(m => m.id === msgId ? { ...m, status: 'sent' } : m));

                setTimeout(() => {
                    setFileTransferProgress(prev => {
                        const newState = { ...prev };
                        delete newState[msgId];
                        return newState;
                    });
                }, 500);

            } catch (e) {
                console.error("Error sending file:", e);
            }

        } else if (typeof content === 'string') {
            const wireContent = type === MessageType.TEXT ? await keyExchangeService.encrypt(content) : content;

            const msg: ChatMessage = {
                id: msgId,
                type,
                sender: type === MessageType.SYSTEM ? 'system' : 'me',
                content,
                timestamp,
                status: 'sent',
                ...extra
            };
            
            // Send with actual role for the wire
            const wireMsg = { ...msg, content: wireContent, sender: type === MessageType.SYSTEM ? 'system' : (roleRef.current || 'me') };
            sendData(JSON.stringify(wireMsg), 'chat');
            
            if (type === MessageType.TEXT || type === MessageType.SYSTEM) {
                setMessages(prev => [...prev, msg]);
                if (type === MessageType.TEXT) onPlaySound('sent');
                
                if (type === MessageType.SYSTEM && typeof content === 'string' && content.includes('تم إنهاء المكالمة')) {
                    setTimeout(() => {
                        setMessages(prev => prev.filter(m => m.id !== msgId));
                    }, 3000);
                }
            } else if (type === MessageType.REACTION) {
                setLastReaction({ emoji: content as string, timestamp: Date.now() });
            }
        }
    }, [onPlaySound, sendData, getBufferedAmount, roleRef]);

    const clearMessages = useCallback(() => {
        setMessages(prev => {
            prev.forEach(msg => {
                if (msg.type === MessageType.FILE && typeof msg.content === 'string' && msg.content.startsWith('blob:')) {
                    URL.revokeObjectURL(msg.content);
                }
            });
            return [];
        });
        setLastReaction(null);
        incomingFilesRef.current = {};
        setFileTransferProgress({});
    }, []);

    return {
        messages,
        setMessages,
        lastReaction,
        setLastReaction,
        handleChatMessage,
        sendChatMessage,
        clearMessages,
        fileTransferProgress
    };
};
