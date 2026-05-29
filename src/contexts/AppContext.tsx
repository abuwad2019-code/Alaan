import React, { createContext, useContext, useState, ReactNode, useEffect, useCallback } from 'react';
import { AppView } from '../types';
import { settingsService } from '../services/SettingsService';
import { Preferences } from '@capacitor/preferences';

import { Device } from '@capacitor/device';
import { LocalDiscoveryService } from '../services/LocalDiscoveryService';

import { useAppStore } from '../store/useAppStore';

interface AppContextType {
    view: AppView;
    setView: (view: AppView) => void;
    isDark: boolean;
    setIsDark: (val: boolean | ((prev: boolean) => boolean)) => void;
    isOfflineMode: boolean;
    setIsOfflineMode: (offline: boolean) => void;
    offlineModeType: 'devices';
    setOfflineModeType: (type: 'devices') => void;
    showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
    confirm: (msg: string, title?: string) => Promise<boolean>;
    syncSettings: () => Promise<void>;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

export const AppProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
    const view = useAppStore(s => s.view);
    const setView = useAppStore(s => s.setView);
    const isDark = useAppStore(s => s.isDark);
    const toggleDark = useAppStore(s => s.toggleDark);
    const setIsDarkAction = useAppStore(s => s.setIsDark);
    const isOfflineMode = useAppStore(s => s.isOfflineMode);
    const setIsOfflineMode = useAppStore(s => s.setIsOfflineMode);
    const offlineModeType = useAppStore(s => s.offlineModeType);
    const setOfflineModeType = useAppStore(s => s.setOfflineModeType);
    const showToast = useAppStore(s => s.showToast);
    const confirm = useAppStore(s => s.confirm);
    const setConfirmData = useAppStore(s => s.setConfirmData);
    const toast = useAppStore(s => s.toast);
    const confirmData = useAppStore(s => s.confirmData);
    const init = useAppStore(s => s.init);
    const syncSettings = useAppStore(s => s.syncSettings);

    const setIsDark = useCallback((val: boolean | ((prev: boolean) => boolean)) => {
        if (typeof val === 'function') {
            toggleDark();
        } else {
            setIsDarkAction(val);
        }
    }, [toggleDark, setIsDarkAction]);

    useEffect(() => {
        init();
    }, [init]);

    const contextValue = React.useMemo(() => ({
        view, 
        setView, 
        isDark, 
        setIsDark, 
        isOfflineMode, 
        setIsOfflineMode,
        offlineModeType,
        setOfflineModeType,
        showToast,
        confirm,
        syncSettings
    }), [view, setView, isDark, setIsDark, isOfflineMode, setIsOfflineMode, offlineModeType, setOfflineModeType, showToast, confirm, syncSettings]);

    return (
        <AppContext.Provider value={contextValue}>
            {children}
            {toast && (
                <div className="fixed bottom-20 left-1/2 -translate-x-1/2 z-[200] animate-bounce-in">
                    <div className={`px-6 py-3 rounded-2xl shadow-2xl border flex items-center gap-3 ${
                        toast.type === 'success' ? 'bg-emerald-500/90 border-emerald-400 text-white' :
                        toast.type === 'error' ? 'bg-rose-500/90 border-rose-400 text-white' :
                        'bg-slate-800/90 border-slate-700 text-white'
                    }`}>
                        <span className="font-bold text-sm">{toast.msg}</span>
                    </div>
                </div>
            )}
            {confirmData && (
                <div className="fixed inset-0 z-[200] flex items-center justify-center p-6 bg-black/80 animate-fade-in">
                    <div className="bg-white dark:bg-brand-surface border border-slate-200 dark:border-slate-700 w-full max-w-xs rounded-3xl p-6 shadow-2xl animate-scale-in">
                        {confirmData.title && <h3 className="text-lg font-bold mb-2 dark:text-white">{confirmData.title}</h3>}
                        <p className="text-slate-600 dark:text-slate-300 mb-6 font-medium">{confirmData.msg}</p>
                        <div className="flex gap-3">
                            <button 
                                onClick={() => { confirmData.resolve(false); setConfirmData(null); }}
                                className="flex-1 py-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 font-bold hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
                            >
                                إلغاء
                            </button>
                            <button 
                                onClick={() => { confirmData.resolve(true); setConfirmData(null); }}
                                className="flex-1 py-3 rounded-xl bg-emerald-500 text-white font-bold hover:bg-emerald-600 transition-colors shadow-lg shadow-emerald-500/20"
                            >
                                موافق
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </AppContext.Provider>
    );
};

export const useAppContext = () => {
    const context = useContext(AppContext);
    if (context === undefined) {
        throw new Error('useAppContext must be used within an AppProvider');
    }
    return context;
};
