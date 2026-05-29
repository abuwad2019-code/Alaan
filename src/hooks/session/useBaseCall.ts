import { useCallback, useRef } from 'react';

/**
 * Base hook for managing call-related timers and common logic.
 * Shared between useOnlineCall and useOfflineCall to reduce duplication.
 */
export const useBaseCall = () => {
    const ringingTimeoutRef = useRef<NodeJS.Timeout | null>(null);
    const answerTimeoutRef = useRef<NodeJS.Timeout | null>(null);
    const callPingIntervalRef = useRef<NodeJS.Timeout | null>(null);
    const lastCallPongRef = useRef<number>(0);

    const cleanupCallTimeouts = useCallback(() => {
        if (ringingTimeoutRef.current) clearTimeout(ringingTimeoutRef.current);
        if (answerTimeoutRef.current) clearTimeout(answerTimeoutRef.current);
        if (callPingIntervalRef.current) clearInterval(callPingIntervalRef.current);
        
        ringingTimeoutRef.current = null;
        answerTimeoutRef.current = null;
        callPingIntervalRef.current = null;
    }, []);

    const startCallPing = useCallback((
        sendPing: () => void, 
        onTimeout: () => void, 
        intervalMs: number = 2000, 
        timeoutMs: number = 15000
    ) => {
        if (callPingIntervalRef.current) clearInterval(callPingIntervalRef.current);
        
        lastCallPongRef.current = Date.now();
        callPingIntervalRef.current = setInterval(() => {
            if (Date.now() - lastCallPongRef.current > timeoutMs) {
                console.log("CALL_BASE: Heartbeat timeout.");
                onTimeout();
            } else {
                sendPing();
            }
        }, intervalMs);
    }, []);

    const updateLastPong = useCallback(() => {
        lastCallPongRef.current = Date.now();
    }, []);

    return {
        ringingTimeoutRef,
        answerTimeoutRef,
        callPingIntervalRef,
        lastCallPongRef,
        cleanupCallTimeouts,
        startCallPing,
        updateLastPong
    };
};
