import { useRef, useCallback, useMemo, useEffect } from 'react';
import { SignalingManager } from '../services/SignalingManager';

export const useSignaling = () => {
    const signalingRef = useRef<SignalingManager | null>(null);
    if (!signalingRef.current) {
        signalingRef.current = new SignalingManager();
    }

    const cleanupSignaling = useCallback(() => {
        signalingRef.current?.cleanup();
    }, []);

    // Cleanup on unmount
    useEffect(() => {
        return () => {
            console.log("SIGNALING: Hook unmounting, cleaning up manager...");
            cleanupSignaling();
        };
    }, [cleanupSignaling]);

    return useMemo(() => ({
        signaling: signalingRef.current!,
        cleanupSignaling
    }), [cleanupSignaling]);
};
