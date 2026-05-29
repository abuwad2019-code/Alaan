import { useEffect, useRef } from 'react';
import { Capacitor } from '@capacitor/core';
import { PrivacyScreen } from '@capacitor-community/privacy-screen';
import { App as CapApp } from '@capacitor/app';
import { Haptics } from '@capacitor/haptics';
import { BaseSessionContext } from '../../types';

export const useSessionLifecycle = (
    activeSession: BaseSessionContext,
    isOfflineMode: boolean,
    onEndSession: () => void,
    ui: {
        setShowExitConfirmation: (show: boolean) => void;
        setShowEmojiPicker: (show: boolean) => void;
        showEmojiPicker: boolean;
        setShowStickerManager: (show: boolean) => void;
        showStickerManager: boolean;
        setEditingMessage: (msg: any) => void;
        editingMessage: any;
        setMessageToDelete: (id: string | null) => void;
        messageToDelete: string | null;
        setShowEndCallConfirmation: (show: boolean) => void;
        showEndCallConfirmation: boolean;
    }
) => {
    const isPrivacyScreenEnabledRef = useRef(false);
    const wasActiveRef = useRef(false);

    const uiRef = useRef(ui);
    useEffect(() => { uiRef.current = ui; }, [ui]);

    // Privacy Screen
    useEffect(() => {
        let isMounted = true;
        const enablePrivacy = async () => {
            if (!isMounted) return;
            const isPromotion = localStorage.getItem('promotion_mode') === 'true';
            if (Capacitor.isNativePlatform() && !isPromotion && !isPrivacyScreenEnabledRef.current) {
                try {
                    await PrivacyScreen.enable();
                    if (isMounted) isPrivacyScreenEnabledRef.current = true;
                    else await PrivacyScreen.disable();
                } catch (e) {
                    console.warn('PrivacyScreen enable error:', e);
                }
            }
        };
        const timer = setTimeout(enablePrivacy, 500);
        return () => {
            isMounted = false;
            clearTimeout(timer);
            if (Capacitor.isNativePlatform()) {
                PrivacyScreen.disable()
                    .then(() => { isPrivacyScreenEnabledRef.current = false; })
                    .catch(e => console.warn('PrivacyScreen disable error:', e));
            }
        };
    }, []);

    // Session auto-end
    useEffect(() => {
        if ((activeSession.appState as any) === 'active') {
            wasActiveRef.current = true;
        } else if (wasActiveRef.current && isOfflineMode && (activeSession.appState as any) !== 'active') {
            onEndSession();
        }
    }, [activeSession.appState, isOfflineMode, onEndSession]);

    // Back button handling - Use REFS to avoid re-adding listener on UI changes
    useEffect(() => {
        if (!Capacitor.isNativePlatform()) return;
        let backButtonListener: any;
        let isMounted = true;

        const setupListener = async () => {
            const listener = await CapApp.addListener('backButton', () => {
                const currentUi = uiRef.current;
                if (currentUi.showEmojiPicker) {
                    currentUi.setShowEmojiPicker(false);
                } else if (currentUi.showStickerManager) {
                    currentUi.setShowStickerManager(false);
                } else if (currentUi.editingMessage) {
                    currentUi.setEditingMessage(null);
                } else if (currentUi.messageToDelete) {
                    currentUi.setMessageToDelete(null);
                } else if (currentUi.showEndCallConfirmation) {
                    currentUi.setShowEndCallConfirmation(false);
                } else {
                    currentUi.setShowExitConfirmation(true);
                }
            });
            if (isMounted) backButtonListener = listener;
            else listener.remove();
        };
        setupListener();

        return () => { 
            isMounted = false;
            if (backButtonListener) backButtonListener.remove(); 
        };
    }, []); // Run only ONCE when session view mounts

    // Haptics on incoming call
    useEffect(() => {
        let interval: NodeJS.Timeout;
        if (activeSession.incomingCallRequest) {
            Haptics.vibrate({ duration: 500 }).catch(() => {});
            interval = setInterval(() => {
                Haptics.vibrate({ duration: 500 }).catch(() => {});
            }, 1500);
        }
        return () => { if (interval) clearInterval(interval); };
    }, [activeSession.incomingCallRequest]);
};
