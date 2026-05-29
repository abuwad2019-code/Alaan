import React, { useState, useEffect, useRef, useCallback } from 'react';
import { ChatMessage, MessageType, BaseSessionContext, FloatingEmoji, CallState } from '../types';
import { Phone } from 'lucide-react';
import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { Keyboard } from '@capacitor/keyboard';
import { Haptics } from '@capacitor/haptics';
import { PrivacyScreen } from '@capacitor-community/privacy-screen';

import { useSessionTimer } from '../hooks/useSessionTimer';
import { useFileHandler } from '../hooks/useFileHandler';
import { useProximity } from '../hooks/useProximity';
import { useSessionContext } from '../contexts/SessionContext';
import { useOfflineSessionContext } from '../contexts/OfflineSessionContext';
import { useMediaContext } from '../contexts/MediaContext';
import { useAppContext } from '../contexts/AppContext';
import { settingsService } from '../services/SettingsService';

// Hooks
import { useCallSignals } from '../hooks/useCallSignals';
import { useAutoMediaToggle } from '../hooks/useAutoMediaToggle';

// Components
import { DraggableLocalVideo } from '../components/DraggableLocalVideo';
import { ChatArea } from '../components/session/ChatArea';
import { SessionHeader } from '../components/session/SessionHeader';
import { MessageInput } from '../components/session/MessageInput';
import { FloatingEmojiLayer } from '../components/session/FloatingEmojiLayer';
import { VideoLayer } from '../components/session/VideoLayer';
import { Overlays } from '../components/session/Overlays';
import { DirectAudioCallView } from '../components/session/DirectAudioCallView';
import { StickerManager } from '../components/session/StickerManager';

// Refactored Specialized Hooks
import { useSessionUI } from '../hooks/session/useSessionUI';
import { useSessionMedia } from '../hooks/session/useSessionMedia';
import { useSessionLifecycle } from '../hooks/session/useSessionLifecycle';

interface SessionViewProps {
  onEndSession: () => void;
  isOfflineMode: boolean;
}

export const SessionView: React.FC<SessionViewProps> = React.memo(({ onEndSession, isOfflineMode }) => {
  const session = useSessionContext();
  const offlineSession = useOfflineSessionContext();
  const media = useMediaContext();
  const activeSession = (isOfflineMode ? offlineSession : session) as BaseSessionContext;

  const [isSwapped, setIsSwapped] = useState(false);

  // 1. UI Specialized Hook
  const ui = useSessionUI();

  // 2. Proximity Sensor
  const proximity = useProximity(
    (activeSession.appState === 'active' && !!activeSession.isAudioCall) || 
    media.isAudioPlaying,
    activeSession.isSpeakerOn || false
  );

  // 3. Media specialized Hook
  const { 
    remoteVideoRef, 
    handleToggleAudio, 
    handleToggleVideo 
  } = useSessionMedia(activeSession, media, isOfflineMode, proximity.isNear);

  // 4. Lifecycle specialized Hook
  useSessionLifecycle(
    activeSession, 
    isOfflineMode, 
    onEndSession, 
    ui
  );

  // 5. Timer Hook
  const sessionDuration = useSessionTimer();

  // 6. Skip Button Logic (Internal)
  useEffect(() => {
    let timer: any;
    if (activeSession.appState === 'connecting_p2p' || activeSession.appState === 'waiting_for_host') {
      timer = setTimeout(() => ui.setShowSkipButton(true), 10000);
    } else {
      ui.setShowSkipButton(false);
    }
    return () => clearTimeout(timer);
  }, [activeSession.appState]);

  // 7. Reaction Burst Logic
  useEffect(() => { 
    if (activeSession.lastReaction) ui.triggerEmojiBurst(activeSession.lastReaction.emoji); 
  }, [activeSession.lastReaction, ui.triggerEmojiBurst]);

  const {
      isProcessing: isProcessingFile,
      uploadProgress,
      currentFile: uploadingFile,
      fileInputRef,
      cameraInputRef,
      handleFileSelect
  } = useFileHandler(
      (data, extra) => activeSession.sendMessage(data, MessageType.FILE, extra),
      (msg) => console.log(msg),
      isOfflineMode
  );

  // Signaling & Media Toggles
  useCallSignals(activeSession, media, isOfflineMode);
  useAutoMediaToggle(activeSession, media, isOfflineMode);

  const remotePeer = isOfflineMode ? activeSession.remotePeer : (activeSession as any).remotePeer;
  
  const isDirectAudioCall = isOfflineMode && (offlineSession.sessionIntent === 'direct_audio_caller' || offlineSession.sessionIntent === 'direct_audio_callee');

  const displayPeerName = remotePeer?.name || 
        (isOfflineMode ? (offlineSession.discoveredPeers.find(p => p.ip === offlineSession.peerIP)?.name || offlineSession.incomingRequest?.name) : null) || 
        (isDirectAudioCall ? 'مستخدم متصل' : 'مستخدم غير معروف');

  const isRemoteVideoActive = !!(remotePeer?.isCamOn && activeSession.remoteStream && activeSession.remoteStream.getVideoTracks().length > 0);
  
  useEffect(() => {
    if (!isRemoteVideoActive) {
      setIsSwapped(false);
    }
  }, [isRemoteVideoActive]);

  const isVideoMaximized = false; // Could be expanded later

  return (
    <div className="flex flex-col h-full bg-brand-light dark:bg-brand-dark text-brand-textDark dark:text-brand-text relative font-sans overflow-hidden transition-colors duration-300">
        
        {isDirectAudioCall ? (
            <DirectAudioCallView 
                activeSession={activeSession}
                remotePeer={remotePeer}
                peerName={displayPeerName}
                sessionDuration={sessionDuration}
                handleToggleAudio={() => handleToggleAudio(!isOfflineMode ? !media.isMicOn : !(activeSession.isMicOn || false))}
                onEndCall={isOfflineMode ? offlineSession.cleanup : onEndSession}
                onAcceptCall={() => activeSession.acceptCallRequest?.()}
                onRejectCall={() => {
                    activeSession.rejectCallRequest?.();
                    if (isOfflineMode) offlineSession.cleanup();
                }}
                isMicOn={isOfflineMode ? (activeSession.isMicOn || false) : media.isMicOn}
                isSpeakerOn={activeSession.isSpeakerOn || false}
                onToggleSpeaker={activeSession.toggleSpeaker || (() => {})}
            />
        ) : (
            <>
                {/* Chat Background Pattern */}
                <div className={`absolute inset-0 pointer-events-none z-0 transition-all duration-700 ${isVideoMaximized ? 'opacity-0' : (ui.chatBackground ? 'opacity-100' : 'opacity-20')}`} 
                     style={{ 
                         backgroundImage: ui.chatBackground ? `url("${ui.chatBackground}")` : 'url("https://www.transparenttextures.com/patterns/cubes.png")',
                         backgroundSize: ui.chatBackground ? 'cover' : 'auto',
                         backgroundPosition: 'center',
                         backgroundRepeat: ui.chatBackground ? 'no-repeat' : 'repeat'
                     }} />
                
                {/* Semi-transparent overlay to ensure text readability */}
                {ui.chatBackground && !isVideoMaximized && (
                    <div className="absolute inset-0 bg-brand-light/40 dark:bg-brand-dark/60 pointer-events-none z-[1]" />
                )}
            </>
        )}

        <VideoLayer 
          activeSession={activeSession}
          remoteVideoRef={remoteVideoRef}
          isRemoteVideoActive={isRemoteVideoActive}
          remotePeer={remotePeer}
          isVideoMaximized={isVideoMaximized}
          isOfflineMode={isOfflineMode}
          media={media}
          isSwapped={isSwapped}
          localStream={(isOfflineMode ? activeSession.localStream : media.stream) || null}
          isBackCamera={isOfflineMode ? (activeSession.isBackCamera || false) : media.isBackCamera}
        />

        <Overlays 
          activeSession={activeSession}
          isOfflineMode={isOfflineMode}
          media={media}
          showExitConfirmation={ui.showExitConfirmation}
          setShowExitConfirmation={ui.setShowExitConfirmation}
          showEndCallConfirmation={ui.showEndCallConfirmation}
          setShowEndCallConfirmation={ui.setShowEndCallConfirmation}
          messageToDelete={ui.messageToDelete}
          setMessageToDelete={ui.setMessageToDelete}
          messagesToDelete={ui.messagesToDelete}
          setMessagesToDelete={ui.setMessagesToDelete}
          onEndSession={onEndSession}
          isDirectAudioCall={isDirectAudioCall}
        />

        <FloatingEmojiLayer emojis={ui.floatingEmojis} />

        <DraggableLocalVideo
            stream={(isOfflineMode ? activeSession.localStream : media.stream) || null}
            enabled={isOfflineMode ? (activeSession.isCamOn || false) : media.isCamOn}
            isBackCamera={isOfflineMode ? (activeSession.isBackCamera || false) : media.isBackCamera}
            onFlipCamera={isOfflineMode ? activeSession.switchCamera : activeSession.flipCamera}
            remoteStream={activeSession.remoteStream || null}
            remoteEnabled={isRemoteVideoActive}
            isSwapped={isSwapped}
            onToggleSwap={() => setIsSwapped(prev => !prev)}
        />

        {!isDirectAudioCall && (
            <div className={`flex flex-col h-full mx-auto w-full max-w-4xl relative md:border-x md:border-black/5 md:dark:border-white/5 bg-brand-light dark:bg-brand-dark/95 shadow-xl ${isVideoMaximized ? 'z-[110]' : 'z-50'}`}>
                <div 
                    style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 0.5rem)' }}
                    className={`transition-all duration-500 ${isVideoMaximized ? 'bg-black/20' : 'bg-brand-light dark:bg-brand-dark border-b border-black/5 dark:border-white/5 pb-4'}`}
                >
                    <SessionHeader 
                        remotePeer={remotePeer} 
                        peerName={displayPeerName}
                        sessionDuration={sessionDuration} 
                        isRelayMode={activeSession.isRelayMode}
                        callState={activeSession.callState}
                        callType={activeSession.callType}
                        onAudioCall={() => activeSession.requestCall?.('audio')}
                        onVideoCall={() => activeSession.requestCall?.('video')}
                        onEndCall={() => ui.setShowEndCallConfirmation(true)}
                        onEndSession={() => ui.setShowExitConfirmation(true)}
                        isAudioEnabled={isOfflineMode ? (activeSession.isMicOn || false) : media.isMicOn}
                        isVideoEnabled={isOfflineMode ? (activeSession.isCamOn || false) : media.isCamOn}
                        onToggleAudio={handleToggleAudio}
                        onToggleVideo={handleToggleVideo}
                        onFlipCamera={isOfflineMode ? activeSession.switchCamera : activeSession.flipCamera}
                        selectedMessages={ui.selectedMessages}
                        onClearSelection={() => ui.setSelectedMessages([])}
                        onDeleteMessages={ui.setMessagesToDelete}
                        onEditMessage={ui.setEditingMessage}
                    />
                </div>

                <div className={`flex-1 flex flex-col min-h-0 w-full relative z-10 transition-all duration-500 ${isVideoMaximized ? 'opacity-0 scale-95 translate-y-10 pointer-events-none' : 'opacity-100'}`}
                    onClick={() => {
                        ui.dismissKeyboard();
                        ui.setShowEmojiPicker(false);
                        ui.setSelectedMessages([]);
                    }}>
                    <ChatArea 
                        messages={activeSession.messages}
                        remotePeer={remotePeer}
                        remoteStream={activeSession.remoteStream || null}
                        onDeleteMessage={ui.setMessageToDelete}
                        onEditMessage={ui.setEditingMessage}
                        onReply={ui.handleMessageClick}
                        fileTransferProgress={activeSession.fileTransferProgress}
                        uploadingFile={uploadingFile}
                        uploadProgress={uploadProgress}
                        peerName={displayPeerName}
                        selectedMessageId={ui.selectedMessage?.id}
                        selectedMessageIds={ui.selectedMessages.map(m => m.id)}
                        onSelectRequest={ui.setSelectedMessage}
                        onToggleSelect={ui.toggleSelectMessage}
                    />

                    <MessageInput 
                        replyingTo={ui.replyingTo}
                        setReplyingTo={ui.setReplyingTo}
                        editingMessage={ui.editingMessage}
                        setEditingMessage={ui.setEditingMessage}
                        onSendMessage={activeSession.sendMessage}
                        onEditMessage={activeSession.editMessage}
                        localStream={media.stream}
                        isProcessingFile={isProcessingFile}
                        handleFileSelect={handleFileSelect}
                        showEmojiPicker={ui.showEmojiPicker}
                        setShowEmojiPicker={ui.setShowEmojiPicker}
                        onSendReaction={(emoji) => {
                            activeSession.sendReaction(emoji);
                            ui.triggerEmojiBurst(emoji);
                        }}
                        dismissKeyboard={ui.dismissKeyboard}
                        fileInputRef={fileInputRef}
                        cameraInputRef={cameraInputRef}
                        onOpenStickerManager={() => ui.setShowStickerManager(true)}
                    />
                </div>

                <StickerManager 
                    isOpen={ui.showStickerManager} 
                    onClose={() => ui.setShowStickerManager(false)} 
                />

                {proximity.isNear && activeSession.isAudioCall && !activeSession.isVideoCall && (
                    <div className="fixed inset-0 bg-black z-[9999] flex flex-col items-center justify-center pointer-events-auto">
                        <div className="text-white/20 flex flex-col items-center gap-4">
                            <Phone className="w-12 h-12 animate-pulse" />
                            <p className="text-sm font-medium tracking-widest uppercase opacity-50">Active Voice Call</p>
                        </div>
                    </div>
                )}
            </div>
        )}
    </div>
  );
});
