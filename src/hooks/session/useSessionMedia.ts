import { useEffect, useRef, useCallback } from 'react';
import { BaseSessionContext } from '../../types';

export const useSessionMedia = (
  activeSession: BaseSessionContext, 
  media: any, 
  isOfflineMode: boolean,
  proximityNear: boolean
) => {
    const remoteVideoRef = useRef<HTMLVideoElement>(null);
    const lastUpdatedStreamRef = useRef<MediaStream | null>(null);

    // Remote stream rendering
    useEffect(() => {
        const videoEl = remoteVideoRef.current;
        const remoteStream = activeSession.remoteStream;
        if (videoEl && remoteStream) {
            if (videoEl.srcObject !== remoteStream) {
                videoEl.srcObject = remoteStream;
                videoEl.muted = false;
                videoEl.play().catch(e => console.log("Remote play err", e));
            }
        } else if (videoEl) {
            videoEl.srcObject = null;
        }
    }, [activeSession.remoteStream]);

    // Volume control based on proximity
    useEffect(() => {
        if (remoteVideoRef.current && activeSession.isAudioCall && !activeSession.isVideoCall) {
            remoteVideoRef.current.volume = proximityNear ? 0.1 : 1.0;
        }
    }, [proximityNear, activeSession.isAudioCall, activeSession.isVideoCall]);

    // Stream updates
    useEffect(() => {
        if (media.stream && activeSession.appState === 'active' && activeSession.updateStream) {
            if (isOfflineMode && activeSession.callState !== 'active') return;
            
            if (lastUpdatedStreamRef.current === media.stream) return;
            
            console.log("SESSION_VIEW_MEDIA: Updating WebRTC stream");
            activeSession.updateStream(media.stream);
            lastUpdatedStreamRef.current = media.stream;
        }
    }, [media.stream, isOfflineMode, activeSession.appState, activeSession.updateStream, activeSession.callState]);

    const handleToggleAudio = useCallback(async (enabled: boolean) => {
        try {
            if (isOfflineMode) {
                activeSession.toggleAudio?.(enabled);
            } else {
                if (activeSession.callState === 'idle') {
                    activeSession.requestCall?.('audio');
                    return;
                }
                const newStream = await media.toggleAudio(enabled);
                if (newStream && activeSession.updateStream) {
                    await activeSession.updateStream(newStream);
                }
            }
        } catch (error) {
            console.error("SESSION_MEDIA: Failed to toggle audio", error);
        }
    }, [isOfflineMode, activeSession, media]);

    const handleToggleVideo = useCallback(async (enabled: boolean) => {
        try {
            if (isOfflineMode) {
                activeSession.toggleVideo?.(enabled);
            } else {
                if (activeSession.callState === 'idle') {
                    activeSession.requestCall?.('video');
                    return;
                }
                const newStream = await media.toggleVideo(enabled);
                if (newStream && activeSession.updateStream) {
                    await activeSession.updateStream(newStream);
                }
            }
        } catch (error) {
            console.error("SESSION_MEDIA: Failed to toggle video", error);
        }
    }, [isOfflineMode, activeSession, media]);

    return {
        remoteVideoRef,
        handleToggleAudio,
        handleToggleVideo
    };
};
