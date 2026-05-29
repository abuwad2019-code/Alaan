import { useState, useEffect, useCallback, useRef } from 'react';
import { ChatMessage, FloatingEmoji } from '../../types';
import { settingsService } from '../../services/SettingsService';
import { Keyboard } from '@capacitor/keyboard';

export const useSessionUI = () => {
  const [chatBackground, setChatBackground] = useState<string | null>(settingsService.get('chatBackground'));
  const [replyingTo, setReplyingTo] = useState<ChatMessage | null>(null);
  const [editingMessage, setEditingMessage] = useState<ChatMessage | null>(null);
  const [messagesToDelete, setMessagesToDeleteState] = useState<string[]>([]);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [floatingEmojis, setFloatingEmojis] = useState<FloatingEmoji[]>([]);
  const [showExitConfirmation, setShowExitConfirmation] = useState(false);
  const [showEndCallConfirmation, setShowEndCallConfirmation] = useState(false);
  const [showSkipButton, setShowSkipButton] = useState(false);
  const [showStickerManager, setShowStickerManager] = useState(false);
  const [selectedMessages, setSelectedMessages] = useState<ChatMessage[]>([]);

  // Backwards compatibility computations
  const selectedMessage = selectedMessages.length === 1 ? selectedMessages[0] : null;
  const messageToDelete = messagesToDelete.length > 0 ? messagesToDelete[0] : null;

  const setSelectedMessage = useCallback((msg: ChatMessage | null) => {
    setSelectedMessages(msg ? [msg] : []);
  }, []);

  const toggleSelectMessage = useCallback((msg: ChatMessage | null) => {
    if (msg === null) {
      setSelectedMessages([]);
      return;
    }
    setSelectedMessages(prev => {
      const exists = prev.some(m => m.id === msg.id);
      if (exists) {
        return prev.filter(m => m.id !== msg.id);
      } else {
        return [...prev, msg];
      }
    });
  }, []);

  const setMessageToDelete = useCallback((id: string | null) => {
    setMessagesToDeleteState(id ? [id] : []);
  }, []);

  const setMessagesToDelete = useCallback((ids: string[]) => {
    setMessagesToDeleteState(ids);
  }, []);

  useEffect(() => {
    const handleSettingsChange = (e: Event) => {
        const customEvent = e as CustomEvent;
        if (customEvent.detail && customEvent.detail.key === 'chatBackground') {
            setChatBackground(customEvent.detail.value);
        }
    };
    window.addEventListener('app-settings-changed', handleSettingsChange);
    return () => window.removeEventListener('app-settings-changed', handleSettingsChange);
  }, []);

  const triggerFloatingEmoji = useCallback((emoji: string) => {
      const id = Date.now() + Math.random();
      const left = Math.random() * 60 + 20;
      const rotateStart = Math.random() * 40 - 20;
      const rotateEnd = Math.random() * 100 - 50;
      
      let type: 'emoji' | 'icon' | 'image' | 'text' = 'emoji';
      let content = emoji;

      if (emoji.startsWith('icon:')) {
          type = 'icon';
          content = emoji.split('icon:')[1];
      } else if (emoji.startsWith('image:')) {
          type = 'image';
          content = emoji.split('image:')[1];
      } else if (emoji.startsWith('text:')) {
          type = 'text';
          content = emoji.split('text:')[1];
      }

      setFloatingEmojis(prev => [...prev, { id, emoji: content, type, left, rotateStart, rotateEnd }]);
      setTimeout(() => setFloatingEmojis(prev => prev.filter(f => f.id !== id)), 3000);
  }, []);

  const triggerEmojiBurst = useCallback((emoji: string) => {
      const count = Math.floor(Math.random() * 3) + 3;
      for (let i = 0; i < count; i++) { setTimeout(() => triggerFloatingEmoji(emoji), i * 150); }
  }, [triggerFloatingEmoji]);

  const dismissKeyboard = async () => {
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
      try { await Keyboard.hide(); } catch (e) { }
  };

  const handleMessageClick = useCallback((msg: ChatMessage) => {
      setReplyingTo(prev => prev?.id === msg.id ? null : msg);
  }, []);

  return {
    chatBackground,
    replyingTo,
    setReplyingTo,
    editingMessage,
    setEditingMessage,
    messageToDelete,
    setMessageToDelete,
    messagesToDelete,
    setMessagesToDelete,
    showEmojiPicker,
    setShowEmojiPicker,
    floatingEmojis,
    showExitConfirmation,
    setShowExitConfirmation,
    showEndCallConfirmation,
    setShowEndCallConfirmation,
    showSkipButton,
    setShowSkipButton,
    showStickerManager,
    setShowStickerManager,
    selectedMessage,
    setSelectedMessage,
    selectedMessages,
    setSelectedMessages,
    toggleSelectMessage,
    triggerEmojiBurst,
    dismissKeyboard,
    handleMessageClick
  };
};
