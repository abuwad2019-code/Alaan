import { useEffect } from 'react';
import { AppSessionState } from '../types';

import { TEXTS } from '../constants';

export const useSessionTimeouts = (
    appState: AppSessionState,
    isReconnecting: boolean,
    onTimeout: (reason: string) => void
) => {
    useEffect(() => {
        let timeout: NodeJS.Timeout;
        if (appState === 'connecting_p2p') {
            timeout = setTimeout(() => {
                console.warn("SESSION: P2P Connection timed out");
                onTimeout(TEXTS.SESSION.P2P_TIMEOUT);
            }, 30000); // Increased from 15s to 30s
        } else if (appState === 'waiting_for_host') {
            timeout = setTimeout(() => {
                console.warn("SESSION: Host response timed out");
                onTimeout(TEXTS.SESSION.HOST_TIMEOUT);
            }, 60000);
        } else if (isReconnecting) {
             // Add timeout for reconnection attempts (increased to 30s to allow ICE restart)
             timeout = setTimeout(() => {
                console.warn("SESSION: Reconnection timed out");
                onTimeout(TEXTS.SESSION.CONN_LOST);
            }, 30000);
        }
        return () => clearTimeout(timeout);
    }, [appState, isReconnecting, onTimeout]);
};
