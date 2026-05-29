import { useRef, useState, useCallback, useEffect, useMemo } from 'react';
import { WebRTCManager } from '../services/WebRTCManager';

export const useWebRTC = () => {
    const [rtcInstance, setRtcInstance] = useState<WebRTCManager>(() => new WebRTCManager());
    const webrtcRef = useRef<WebRTCManager>(rtcInstance);
    
    // Sync ref with state
    useEffect(() => {
        webrtcRef.current = rtcInstance;
    }, [rtcInstance]);

    const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
    const [connectionState, setConnectionState] = useState<RTCPeerConnectionState>('new');
    const [isDataChannelOpen, setIsDataChannelOpen] = useState(false);
    const [connectionQuality, setConnectionQuality] = useState<'Good' | 'Poor'>('Good');

    // Re-bind listeners when the instance changes
    useEffect(() => {
        const rtc = rtcInstance;
        
        const originalOnTrack = rtc.onTrack;
        rtc.onTrack = (stream) => {
            console.log("HOOK: Remote stream received");
            setRemoteStream(stream);
            if (originalOnTrack) originalOnTrack(stream);
        };

        const originalOnConnectionStateChange = rtc.onConnectionStateChange;
        rtc.onConnectionStateChange = (state) => {
            console.log(`HOOK: Connection State: ${state}`);
            setConnectionState(state);
            if (state === 'closed' || state === 'failed') {
                setIsDataChannelOpen(false);
            }
            if (originalOnConnectionStateChange) originalOnConnectionStateChange(state);
        };

        const originalOnDataChannelOpen = rtc.onDataChannelOpen;
        rtc.onDataChannelOpen = (label) => {
            console.log(`HOOK: Data Channel Open: ${label}`);
            // Consider data channel open only when ALL required channels are open
            if (rtc.areAllChannelsOpen()) {
                setIsDataChannelOpen(true);
            }
            if (originalOnDataChannelOpen) originalOnDataChannelOpen(label);
        };

        const originalOnDataChannelClose = rtc.onDataChannelClose;
        rtc.onDataChannelClose = (label) => {
            console.log(`HOOK: Data Channel Close: ${label}`);
            if (!rtc.areAllChannelsOpen()) {
                setIsDataChannelOpen(false);
            }
            if (originalOnDataChannelClose) originalOnDataChannelClose(label);
        };

        const originalOnConnectionQualityChange = rtc.onConnectionQualityChange;
        rtc.onConnectionQualityChange = (quality) => {
            setConnectionQuality(quality);
            if (originalOnConnectionQualityChange) originalOnConnectionQualityChange(quality);
        };

        return () => {
            // Cleanup listeners on the old instance to prevent memory leaks
            rtc.onTrack = null;
            rtc.onConnectionStateChange = null;
            rtc.onDataChannelOpen = null;
            rtc.onDataChannelClose = null;
            rtc.onConnectionQualityChange = null;
        };
    }, [rtcInstance]);

    const initWebRTC = useCallback((role: 'host' | 'guest') => {
        console.log(`HOOK: Initializing WebRTC for ${role}`);
        webrtcRef.current.init(role);
    }, []);

    const cleanupWebRTC = useCallback(() => {
        console.log("HOOK: Cleaning up WebRTC");
        webrtcRef.current.close();
        
        // CRITICAL: Create new instance and update ref IMMEDIATELY
        // This prevents async race conditions where startHosting/joinSession
        // might access the ref before the next render's useEffect runs.
        const newInstance = new WebRTCManager();
        webrtcRef.current = newInstance;
        
        setRtcInstance(newInstance);
        setRemoteStream(null);
        setConnectionState('new');
        setIsDataChannelOpen(false);
        setConnectionQuality('Good');
    }, []);

    // Cleanup on unmount
    useEffect(() => {
        return () => {
            console.log("WEBRTC: Hook unmounting, closing connection...");
            webrtcRef.current.close();
        };
    }, []);

    return useMemo(() => ({
        webrtcRef,
        remoteStream,
        setRemoteStream,
        connectionState,
        isDataChannelOpen,
        connectionQuality,
        initWebRTC,
        cleanupWebRTC
    }), [
        remoteStream,
        connectionState,
        isDataChannelOpen,
        connectionQuality,
        initWebRTC,
        cleanupWebRTC
    ]);
};
