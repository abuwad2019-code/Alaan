import { useEffect, useCallback, useState, useRef } from 'react';
import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { Preferences } from '@capacitor/preferences';
import { backgroundService } from '../services/BackgroundService';
import { settingsService } from '../services/SettingsService';
import { PagerMode, AppView } from '../types';

export const useNativeSignals = (
    pager: any,
    offlineSession: any,
    setIsOfflineMode: (offline: boolean) => void,
    setCurrentView: (view: AppView) => void,
    setPendingJoinCode: (code: string | null) => void,
    setIsCheckingPending: (checking: boolean) => void
) => {
    
    const processedSignalsRef = useRef<Set<string>>(new Set());
    
    // Stable refs for dependencies to prevent effect churn
    const pagerRef = useRef(pager);
    const offlineSessionRef = useRef(offlineSession);
    const viewRef = useRef({ setIsOfflineMode, setCurrentView, setPendingJoinCode, setIsCheckingPending });

    const isAcceptingPhaseRef = useRef(false);
    
    useEffect(() => { 
        pagerRef.current = pager;
        offlineSessionRef.current = offlineSession;
        viewRef.current = { setIsOfflineMode, setCurrentView, setPendingJoinCode, setIsCheckingPending };
    });
    
    const checkPendingSignal = useCallback(async () => {
        if (!Capacitor.isNativePlatform()) {
            viewRef.current.setIsCheckingPending(false);
            return;
        }
        
        try {
            viewRef.current.setIsCheckingPending(true);
            const plugin = (window as any).Capacitor?.Plugins?.NativeUdp;
            if (!plugin) {
                viewRef.current.setIsCheckingPending(false);
                return;
            }

            const resultPromise = plugin.getPendingSignal();
            const timeoutPromise = new Promise((_, reject) => 
                setTimeout(() => reject(new Error("Native call timeout")), 5000)
            );

            const result = await Promise.race([resultPromise, timeoutPromise]) as any;
            const signalData = result?.data || result?.signal;
            
            if (result && signalData) {
                const signalKey = `${result.ip}_${signalData}_${result.isAccepting}_${result.isRejecting}`;
                if (processedSignalsRef.current.has(signalKey)) return;
                
                processedSignalsRef.current.add(signalKey);
                if (processedSignalsRef.current.size > 10) {
                    const first = processedSignalsRef.current.values().next().value;
                    if (first !== undefined) processedSignalsRef.current.delete(first);
                }

                const isAccepting = result.isAccepting === true;
                const isRejecting = result.isRejecting === true;
                const isAutoWakeup = result.isAutoWakeup === true;

                if (isAccepting) {
                    isAcceptingPhaseRef.current = true;
                    setTimeout(() => { isAcceptingPhaseRef.current = false; }, 15000);
                }

                if (!isAccepting && !isRejecting && !isAutoWakeup) return;

                let data: any;
                try { data = JSON.parse(signalData); } catch (e) { data = { type: 'unknown' }; }

                const isOfflineSignal = result.ip !== 'firebase' && (data.type === 'connection_request' || data.type === 'signal' || result.ip !== 'firebase');
                
                if (isAccepting) {
                    pagerRef.current.suppressRinging();
                    offlineSessionRef.current.suppressRinging();
                }

                viewRef.current.setIsOfflineMode(isOfflineSignal);
                window.dispatchEvent(new CustomEvent('offline_toggle', { detail: { state: isOfflineSignal, silent: true } }));
                
                if (isOfflineSignal) {
                    window.dispatchEvent(new CustomEvent('incoming_native_signal', { 
                        detail: { data: signalData, ip: result.ip, isAccepting, isRejecting } 
                    }));
                } else {
                    window.dispatchEvent(new CustomEvent('pager_native_signal', { 
                        detail: { data, isAccepting, isRejecting } 
                    }));
                }
            }
        } catch (e) {
            console.warn("APP: Failed to get pending signal", e);
        } finally {
            viewRef.current.setIsCheckingPending(false);
        }
    }, []); // Empty dependencies because we use refs internally

    useEffect(() => {
        if (Capacitor.isNativePlatform()) {
            const checkInitialFlag = async () => {
                const { value: isAccepting } = await Preferences.get({ key: 'isAcceptingFromNative' });
                const { value: timestamp } = await Preferences.get({ key: 'nativeActionTimestamp' });
                
                if (isAccepting === 'true' && timestamp) {
                    const timeDiff = Date.now() - parseInt(timestamp);
                    if (timeDiff < 10000) { 
                        isAcceptingPhaseRef.current = true;
                        setTimeout(() => { isAcceptingPhaseRef.current = false; }, 15000);
                        pagerRef.current.suppressRinging();
                        offlineSessionRef.current.suppressRinging();
                    }
                }
            };
            checkInitialFlag();

            const timer = setTimeout(() => checkPendingSignal(), 200);
            return () => clearTimeout(timer);
        }
    }, [checkPendingSignal]);

    useEffect(() => {
        const handleAppStateChange = async (state: any) => {
            if (Capacitor.isNativePlatform()) {
                const pagerMode = settingsService.get('pagerMode');
                if (state.isActive) {
                    checkPendingSignal();
                    if (pagerMode === PagerMode.ONLINE) {
                        try {
                            const plugin = (window as any).Capacitor?.Plugins?.NativeUdp;
                            if (plugin) await plugin.stopServiceExplicitly().catch(() => {});
                        } catch (e) {}
                    }
                }
            }
        };

        const listener = CapApp.addListener('appStateChange', handleAppStateChange);
        return () => { listener.then(l => l.remove()); };
    }, [checkPendingSignal]);
    
    useEffect(() => {
        const handlePagerSignal = async (e: any) => {
            let { data, isAccepting, isRejecting } = e.detail;
            if (typeof data === 'string') {
                try { data = JSON.parse(data); } catch (err) { return; }
            }

            if (isAccepting) {
                pagerRef.current.suppressRinging();
                offlineSessionRef.current.suppressRinging();
                viewRef.current.setIsOfflineMode(false);
                backgroundService.cancelCallNotification();
                
                let sessionId = data?.sessionId;
                if (sessionId) pagerRef.current.setIncomingSessionId(sessionId);
                await pagerRef.current.respondToRing('accept');
                viewRef.current.setPendingJoinCode(null);
                viewRef.current.setCurrentView(AppView.JOIN_ENTER_CODE);
            } else if (isRejecting) {
                viewRef.current.setIsOfflineMode(false);
                backgroundService.cancelCallNotification();
                await pagerRef.current.respondToRing('reject');
            }
        };

        const handleOfflineSignal = (e: any) => {
            let { data, isAccepting, isRejecting, isAutoWakeup, ip } = e.detail;
            if (ip === 'firebase') return;

            if (isAccepting || isRejecting || isAutoWakeup) {
                viewRef.current.setIsOfflineMode(true);
                if (isAccepting) {
                    let parsedData: any = data;
                    if (typeof data === 'string') {
                        try { parsedData = JSON.parse(data); } catch (err) {}
                    }
                    const signal = (parsedData?.type === 'signal' && parsedData?.payload) ? parsedData.payload : parsedData;
                    if (signal?.intent === 'direct_audio') {
                        viewRef.current.setCurrentView(AppView.SESSION_ACTIVE);
                    } else {
                        viewRef.current.setCurrentView(AppView.OFFLINE_MODE);
                    }
                }
            }
        };

        window.addEventListener('pager_native_signal', handlePagerSignal as any);
        window.addEventListener('incoming_native_signal', handleOfflineSignal as any);
        return () => {
            window.removeEventListener('pager_native_signal', handlePagerSignal as any);
            window.removeEventListener('incoming_native_signal', handleOfflineSignal as any);
        };
    }, []); // Empty dependencies, logic uses stable refs
};
