import { useState, useEffect, useCallback } from 'react';
import { Capacitor } from '@capacitor/core';

interface ProximityState {
    isNear: boolean;
    isSupported: boolean;
}

export const useProximity = (isActive: boolean, isSpeakerPreferenceOn: boolean = true) => {
    const [state, setState] = useState<ProximityState>({
        isNear: false,
        isSupported: false
    });

    const handleProximityChange = useCallback((status: any) => {
        // cordova-plugin-proximity returns status as 1 (near) or 0 (far)
        const isNear = status === 1 || status === true;
        setState(prev => ({ ...prev, isNear }));
        
        if (Capacitor.isNativePlatform()) {
            const win = window as any;
            
            // Helper to set speakerphone with fallbacks for different plugins
            const setSpeaker = (enabled: boolean) => {
                console.log(`PROXIMITY: Setting speakerphone to ${enabled}`);
                try {
                    // Try our custom updated Proximity plugin first (Android 13 support)
                    if (win.cordova && win.cordova.exec) {
                        win.cordova.exec(null, null, "Proximity", "setSpeaker", [enabled]);
                        console.log("PROXIMITY: Used Proximity.setSpeaker");
                    }
                    // Try SpeakerPhone plugin
                    else if (win.SpeakerPhone && typeof win.SpeakerPhone.setSpeakerphoneOn === 'function') {
                        win.SpeakerPhone.setSpeakerphoneOn(enabled);
                        console.log("PROXIMITY: Used SpeakerPhone.setSpeakerphoneOn");
                    } 
                    // Try Speaker plugin (cordova-plugin-speaker)
                    else if (win.Speaker && typeof win.Speaker.set === 'function') {
                        win.Speaker.set(enabled);
                        console.log("PROXIMITY: Used Speaker.set");
                    }
                    // Try window.plugins.speaker
                    else if (win.plugins && win.plugins.speaker && typeof win.plugins.speaker.set === 'function') {
                        win.plugins.speaker.set(enabled);
                        console.log("PROXIMITY: Used window.plugins.speaker.set");
                    }
                    else {
                        console.warn("PROXIMITY: No speaker control plugin found");
                    }
                } catch (err) {
                    console.error("PROXIMITY: Error setting speakerphone", err);
                }
            };

            if (isNear) {
                console.log("PROXIMITY: Device is NEAR ear - switching to EARPIECE");
                setSpeaker(false);
            } else {
                console.log("PROXIMITY: Device is FAR from ear");
                // Only switch to speaker if NO headset is plugged in AND user wants speaker
                const headsetPlugin = win.HeadsetDetection || (win.plugins && win.plugins.headsetdetection);
                if (headsetPlugin) {
                    headsetPlugin.detect((isPlugged: boolean) => {
                        if (!isPlugged) {
                            console.log(`PROXIMITY: No headset detected - switching to ${isSpeakerPreferenceOn ? 'SPEAKER' : 'EARPIECE'} based on preference`);
                            setSpeaker(isSpeakerPreferenceOn);
                        } else {
                            console.log("PROXIMITY: Headset detected - staying on EARPIECE/HEADSET");
                            setSpeaker(false);
                        }
                    });
                } else {
                    // Fallback if plugin missing
                    setSpeaker(isSpeakerPreferenceOn);
                }
            }
        }
    }, [isSpeakerPreferenceOn]);

    useEffect(() => {
        if (!isActive || !Capacitor.isNativePlatform()) return;
        
        const win = window as any;
        if (win.cordova && win.cordova.exec) {
            console.log("PROXIMITY: Updating speaker preference natively:", isSpeakerPreferenceOn);
            win.cordova.exec(null, null, "Proximity", "setSpeaker", [isSpeakerPreferenceOn]);
        }
    }, [isSpeakerPreferenceOn, isActive]);

    useEffect(() => {
        if (!isActive || Capacitor.getPlatform() === 'web') {
            setState(prev => ({ ...prev, isNear: false }));
            return;
        }

        // Apply preference immediately if sensor is already active and we are NOT near
        if (!state.isNear) {
            const win = window as any;
            if (win.cordova && win.cordova.exec) {
                win.cordova.exec(null, null, "Proximity", "setSpeaker", [isSpeakerPreferenceOn]);
            } else if (win.SpeakerPhone && typeof win.SpeakerPhone.setSpeakerphoneOn === 'function') {
                win.SpeakerPhone.setSpeakerphoneOn(isSpeakerPreferenceOn);
            } else if (win.Speaker && typeof win.Speaker.set === 'function') {
                win.Speaker.set(isSpeakerPreferenceOn);
            }
        }

        const win = window as any;
        
        const startProximity = () => {
            if (win.cordova && win.cordova.exec) {
                console.log("PROXIMITY: Starting via native exec with preference:", isSpeakerPreferenceOn);
                win.cordova.exec(
                    (data: any) => {
                        console.log('PROXIMITY: Native event received:', data);
                        // Our modified Java code sends {near: boolean}
                        if (data && typeof data.near !== 'undefined') {
                            handleProximityChange(data.near);
                        } else {
                            // Fallback for original plugin behavior
                            handleProximityChange(data);
                        }
                    },
                    (err: any) => {
                        console.error('PROXIMITY: Native error:', err);
                    },
                    "Proximity",
                    "start",
                    [isSpeakerPreferenceOn]
                );
                setState(prev => ({ ...prev, isSupported: true }));
            } else if (win.navigator && win.navigator.proximity) {
                // Fallback to standard plugin JS if exec not directly used
                setState(prev => ({ ...prev, isSupported: true }));
                try {
                    win.navigator.proximity.enableSensor();
                    win.addEventListener('proximity', (e: any) => {
                        handleProximityChange(e.near);
                    });
                    if (win.navigator.proximity.watchProximity) {
                        win.navigator.proximity.watchProximity(handleProximityChange);
                    }
                } catch (e) {}
            }
        };

        const stopProximity = () => {
            console.log("PROXIMITY: Stopping sensor");
            if (win.cordova && win.cordova.exec) {
                win.cordova.exec(null, null, "Proximity", "stop", []);
            } else if (win.navigator && win.navigator.proximity) {
                win.navigator.proximity.disableSensor();
            }
            
            // Reset speaker to user preference when sensor disabled
            try {
                if (win.cordova && win.cordova.exec) {
                    win.cordova.exec(null, null, "Proximity", "setSpeaker", [isSpeakerPreferenceOn]);
                }
                // Try SpeakerPhone plugin
                else if (win.SpeakerPhone && typeof win.SpeakerPhone.setSpeakerphoneOn === 'function') {
                    win.SpeakerPhone.setSpeakerphoneOn(isSpeakerPreferenceOn);
                } 
                else if (win.Speaker && typeof win.Speaker.set === 'function') {
                    win.Speaker.set(isSpeakerPreferenceOn);
                }
                else if (win.plugins && win.plugins.speaker && typeof win.plugins.speaker.set === 'function') {
                    win.plugins.speaker.set(isSpeakerPreferenceOn);
                }
            } catch (e) {}
        };

        startProximity();

        return () => {
            stopProximity();
        };
    }, [isActive, handleProximityChange, isSpeakerPreferenceOn]);

    return state;
};
