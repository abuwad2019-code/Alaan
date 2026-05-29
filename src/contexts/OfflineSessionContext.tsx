import React, { createContext, useContext, ReactNode } from 'react';
import { BaseSessionContext } from '../types';
import { useOfflineSession } from '../hooks/useOfflineSession';
import { useAudioContext } from './AudioContext';
import { useAppContext } from './AppContext';
import { DiscoveredPeer } from '../services/LocalDiscoveryService';

interface OfflineSessionContextType extends BaseSessionContext {
    isConnected: boolean;
    localIP: string | null;
    peerIP: string | null;
    
    discoveredPeers: DiscoveredPeer[];
    incomingRequest: { ip: string, name: string, intent?: string } | null;
    connectionError: string | null;
    setConnectionError: (err: string | null) => void;
    isBroadcasting: boolean;
    isDiscovering: boolean;
    startBroadcasting: (name: string, deviceId?: string, password?: string, isBackground?: boolean) => Promise<void>;
    stopBroadcasting: () => void;
    startDiscovery: () => Promise<void>;
    stopDiscovery: () => void;
    scanSubnet: () => Promise<void>;
    isScanningSubnet: boolean;
    requestConnection: (ip: string, myName: string, password?: string, intent?: string) => void;
    acceptConnectionRequest: () => void;
    rejectConnectionRequest: () => void;
    suppressRinging: () => void;
    isSuppressed: boolean;
    
    sessionIntent: string | null;
    setSessionIntent: (intent: string | null) => void;
}

const OfflineSessionContext = createContext<OfflineSessionContextType | undefined>(undefined);

export const OfflineSessionProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
    const { isOfflineMode, setView } = useAppContext();
    const audio = useAudioContext();
    const offlineSession = useOfflineSession(
        isOfflineMode,
        audio.playSoundEffect, 
        audio.playRejectionTone,
        audio.startAlarm, 
        audio.stopAlarm,
        audio.startRingbackTone,
        audio.stopRingbackTone,
        setView
    );

    return (
        <OfflineSessionContext.Provider value={offlineSession}>
            {children}
        </OfflineSessionContext.Provider>
    );
};

export const useOfflineSessionContext = () => {
    const context = useContext(OfflineSessionContext);
    if (context === undefined) {
        throw new Error('useOfflineSessionContext must be used within an OfflineSessionProvider');
    }
    return context;
};
