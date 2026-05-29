import React, { createContext, useContext, ReactNode } from 'react';
import { useMedia } from '../hooks/useMedia';

interface MediaContextType {
    stream: MediaStream | null;
    isMicOn: boolean;
    isCamOn: boolean;
    isBackCamera: boolean;
    isSpeakerOn: boolean;
    isMediaLoading: boolean;
    isAudioPlaying: boolean;
    setIsAudioPlaying: (playing: boolean) => void;
    permissionError: string | null;
    getInitialStream: (audio?: boolean, video?: boolean) => Promise<MediaStream | null>;
    checkHardware: () => Promise<{ hasMic: boolean; hasCam: boolean }>;
    toggleAudio: (enabled?: boolean) => Promise<MediaStream | null>;
    toggleVideo: (enabled?: boolean, ensureAudio?: boolean) => Promise<MediaStream | null>;
    toggleSpeaker: (enabled?: boolean) => Promise<boolean>;
    switchCamera: () => Promise<MediaStream | undefined>;
    stopAll: () => void;
    setPermissionError: (error: string | null) => void;
    startKeepAlive: () => void;
    stopKeepAlive: () => void;
}

const MediaContext = createContext<MediaContextType | undefined>(undefined);

export const MediaProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
    const media = useMedia();

    return (
        <MediaContext.Provider value={media}>
            {children}
        </MediaContext.Provider>
    );
};

export const useMediaContext = () => {
    const context = useContext(MediaContext);
    if (context === undefined) {
        throw new Error('useMediaContext must be used within a MediaProvider');
    }
    return context;
};
