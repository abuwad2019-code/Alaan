import React, { createContext, useContext, ReactNode } from 'react';
import { PeerState, AppSessionState, BaseSessionContext, CallState, CallType } from '../types';
import { useSession } from '../hooks/useSession';
import { useAudioContext } from './AudioContext';
import { useAppContext } from './AppContext';

interface SessionContextType extends BaseSessionContext {
    appState: AppSessionState;
    isReconnecting: boolean;
    isIntentionalRestart: boolean;
    connectionError: string | null;
    remotePeer: PeerState | null;
    sessionPassword: string;
    remoteStream: MediaStream | null;
    
    startHosting: (password: string, initialStream?: MediaStream) => Promise<void>;
    joinSession: (password: string, initialStream?: MediaStream) => Promise<void>;
    cancelJoinSession: () => Promise<void>;
    broadcastSignal: (signal: string) => void;
    updateStream: (stream: MediaStream) => Promise<void>;
    acceptIncoming: (initialStream?: MediaStream) => Promise<void>;
    rejectIncoming: () => Promise<void>;
    endSession: (callback?: () => void) => Promise<void>;
    requestCall: (type: 'audio' | 'video') => void;
    acceptCallRequest: () => void;
    rejectCallRequest: () => void;
    endCall: () => void;
    setCallState: (audio: boolean, video: boolean) => void;
    incomingCallRequest: 'audio' | 'video' | null;
    outgoingCallRequest: 'audio' | 'video' | null;
    callState: CallState;
    callType: CallType;
    isAudioCall: boolean;
    isVideoCall: boolean;
    isPeerRinging: boolean;
}

const SessionContext = createContext<SessionContextType | undefined>(undefined);

export const SessionProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
    const audio = useAudioContext();
    const { showToast } = useAppContext();
    const session = useSession(
        audio.playSoundEffect,
        audio.forceUnlockAudio,
        audio.playRejectionTone,
        () => showToast('قام الضيف بإلغاء طلب الانضمام', 'info')
    );

    return (
        <SessionContext.Provider value={session}>
            {children}
        </SessionContext.Provider>
    );
};

export const useSessionContext = () => {
    const context = useContext(SessionContext);
    if (context === undefined) {
        throw new Error('useSessionContext must be used within a SessionProvider');
    }
    return context;
};
