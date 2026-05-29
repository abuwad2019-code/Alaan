import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { TEXTS, APP_TAGLINE, ADMIN_PWD_HASH } from '../constants';
import { Button } from '../components/Button';
import { Radio, ShieldCheck, Zap, Sun, Moon, Settings, Bell, BellRing, CheckCircle2, Wifi, WifiOff, Globe, Smartphone, Share2, Info, X, ArrowRight, Lock, Key, PowerOff } from 'lucide-react';
import { SettingsModal } from '../components/SettingsModal';
import { useOfflineSessionContext } from '../contexts/OfflineSessionContext';
import { useAppContext } from '../contexts/AppContext';
import { settingsService } from '../services/SettingsService';
import { Capacitor } from '@capacitor/core';
import { NativeSettings, AndroidSettings } from 'capacitor-native-settings';
import { AnimatePresence } from 'framer-motion';

import { NativeUdp } from '../services/NativeUdp';

import { PagerMode } from '../types';

interface HomeViewProps {
  onHost: () => void;
  onJoin: () => void;
  onAdmin: () => void;
  toggleTheme: () => void;
  isDarkMode: boolean;
  isOfflineMode: boolean;
  toggleOfflineMode: () => void;
}

export const HomeView = React.memo(({ 
  onHost, 
  onJoin, 
  onAdmin,
  toggleTheme, 
  isDarkMode, 
  isOfflineMode,
  toggleOfflineMode
}: HomeViewProps) => {
  const { setOfflineModeType } = useAppContext();
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [showHotspotHelp, setShowHotspotHelp] = useState(false);
  const { localIP } = useOfflineSessionContext();
  const [pagerCode, setPagerCode] = useState<string | null>(settingsService.get('pagerCode'));
  const [pagerMode, setPagerMode] = useState<PagerMode>(settingsService.get('pagerMode'));
  const [logoClicks, setLogoClicks] = useState(0);
  const [showAdminLogin, setShowAdminLogin] = useState(false);
  const [adminPassword, setAdminPassword] = useState('');
  const [loginError, setLoginError] = useState(false);

  const handleLogoClick = () => {
    setLogoClicks(prev => prev + 1);
    // Reset clicks after 2 seconds
    setTimeout(() => setLogoClicks(0), 2000);
    
    if (logoClicks + 1 >= 5) {
      setShowAdminLogin(true);
      setLogoClicks(0);
    }
  };

  const handleAdminLogin = () => {
    const encoded = btoa(adminPassword);
    if (encoded === ADMIN_PWD_HASH) {
      onAdmin();
      setShowAdminLogin(false);
      setAdminPassword('');
      setLoginError(false);
    } else {
      setLoginError(true);
      setTimeout(() => setLoginError(false), 2000);
    }
  };

  useEffect(() => {
    const handleSettingsChange = (e: Event) => {
        const customEvent = e as CustomEvent;
        if (customEvent.detail && customEvent.detail.key === 'pagerCode') {
            setPagerCode(customEvent.detail.value);
        }
    };
    window.addEventListener('app-settings-changed', handleSettingsChange);

    const handlePagerModeChange = (e: any) => {
        if (e.detail && e.detail.key === 'pagerMode') {
            setPagerMode(e.detail.value);
        }
    };
    window.addEventListener('app-settings-changed', handlePagerModeChange);

    return () => {
        window.removeEventListener('app-settings-changed', handleSettingsChange);
        window.removeEventListener('app-settings-changed', handlePagerModeChange);
    };
  }, []);

  const cyclePagerMode = async () => {
      let nextMode: PagerMode;
      if (pagerMode === PagerMode.OFFLINE) nextMode = PagerMode.OFF;
      else if (pagerMode === PagerMode.OFF) nextMode = PagerMode.ONLINE;
      else nextMode = PagerMode.OFFLINE;
      
      setPagerMode(nextMode);
      await settingsService.set('pagerMode', nextMode);
      
      if (nextMode === PagerMode.OFFLINE) {
          if (!isOfflineMode) toggleOfflineMode();
      } else {
          if (isOfflineMode) toggleOfflineMode();
      }

      if (Capacitor.isNativePlatform()) {
          try {
              if (nextMode === PagerMode.ONLINE || nextMode === PagerMode.OFF) {
                  // Wait for Javascript layer or stop the foreground service 
                  await NativeUdp.stopServiceExplicitly();
                  await NativeUdp.syncSettings({ pagerMode: nextMode });
              } else {
                  // In Offline mode
                  await NativeUdp.setPagerMode({ mode: nextMode });
              }
          } catch (e) {
              console.error("Failed to set native pager mode", e);
          }
      }
  };
  
  const openHotspotSettings = async () => {
      try {
          // Try Tethering first
          await NativeSettings.openAndroid({ option: (AndroidSettings as any).Tethering });
      } catch (e) {
          console.error("Failed to open hotspot settings, trying Wireless", e);
          try {
              // Wireless often opens "Connection & Sharing" which contains Hotspot
              await NativeSettings.openAndroid({ option: (AndroidSettings as any).Wireless });
          } catch (err) {
              console.error("Failed to open wireless settings, falling back to general", err);
              try {
                  await NativeSettings.openAndroid({ option: AndroidSettings.Settings });
              } catch (err2) {
                  console.error("Failed to open settings", err2);
              }
          }
      }
  };

  const openWifiSettings = async () => {
    try {
        // Use Wifi directly for Wi-Fi settings
        await NativeSettings.openAndroid({ option: AndroidSettings.Wifi });
    } catch (e) {
        console.error("Failed to open wifi settings, trying Wireless", e);
        try {
            await NativeSettings.openAndroid({ option: (AndroidSettings as any).Wireless });
        } catch (err) {
            console.error("Failed to open wireless settings, falling back to general", err);
            try {
                await NativeSettings.openAndroid({ option: AndroidSettings.Settings });
            } catch (err2) {
                console.error("Failed to open settings", err2);
            }
        }
    }
  };

  const marqueeContent = (
    <div className="marquee-item text-sm font-bold text-brand-muted flex items-center gap-8">
      <span className="text-brand-accent font-black">عن التطبيق:</span>
      <span>تم إعداد وتطوير هذا التطبيق بواسطة المهندس <strong className="text-brand-accent">مشير المحسني</strong></span>
      <span className="text-brand-accent">•</span>
      <span>يعمل التطبيق بتقنية الند للند (Peer-to-Peer) لربط المتصلين مباشرة دون خوادم وسيطة</span>
      <span className="text-brand-accent">•</span>
      <span>الخصوصية مضمونة: لا يتم تسجيل أو تخزين أي محادثات، البيانات تمحى فور إغلاق الجلسة</span>
    </div>
  );

  const isPagerSynced = settingsService.get('isPagerCodeSynced');
  const pagerSchedule = settingsService.get('pagerSchedule');
  const isScheduleActive = pagerSchedule?.enabled;

  return (
    <div className={`flex flex-col h-full relative transition-colors duration-500 ${isOfflineMode ? 'bg-amber-50 dark:bg-slate-900' : ''}`}>
      
      {/* Header Tools - NEW STRUCTURE */}
      <div className="absolute top-0 left-0 right-0 z-10 w-full px-4" style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 1rem)' }}>
        <motion.div 
          initial={{ y: -20, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          className="max-w-4xl mx-auto flex justify-between items-center w-full"
        >
          {/* Left: Theme Button */}
          <button
            onClick={toggleTheme}
            className="p-3 rounded-full bg-brand-lightSurface dark:bg-brand-surface text-brand-textDark dark:text-brand-text hover:scale-105 transition-all duration-500 shadow-sm"
          >
            {isDarkMode ? <Sun size={20} /> : <Moon size={20} />}
          </button>

          {/* Center: Pager Mode Cycle Button */}
          <div className="flex flex-col items-center">
              <button
                  onClick={cyclePagerMode}
                  className={`flex items-center gap-2 px-4 py-2 rounded-full font-bold text-xs transition-all duration-300 shadow-sm hover:scale-105 ${
                      pagerMode === PagerMode.OFFLINE ? 'bg-amber-500 text-white ring-2 ring-amber-500/20' : 
                      pagerMode === PagerMode.OFF ? 'bg-slate-500 text-white ring-2 ring-slate-500/20 dark:bg-slate-600' :
                      'bg-emerald-500 text-white ring-2 ring-emerald-500/20'
                  }`}>
                  {pagerMode === PagerMode.OFFLINE ? <WifiOff size={16} /> : 
                   pagerMode === PagerMode.OFF ? <PowerOff size={16} /> : <Globe size={16} />}
                  <span>
                      {pagerMode === PagerMode.OFFLINE ? 'أوفلاين' : 
                       pagerMode === PagerMode.OFF ? 'متوقف' : 'أونلاين'}
                  </span>
              </button>
              {isScheduleActive && (
                  <span className="text-[9px] font-bold text-slate-500 dark:text-slate-400 mt-1 flex items-center gap-1">
                      <BellRing size={10} /> مجدول
                  </span>
              )}
          </div>

          {/* Right: Settings Button */}
          <button
              onClick={() => setIsSettingsOpen(true)}
              className="p-3 rounded-full bg-brand-lightSurface dark:bg-brand-surface text-brand-textDark dark:text-brand-text hover:scale-105 transition-all shadow-sm relative"
          >
              <Settings size={20} />
              {pagerCode && (
                <span className={`absolute top-0 right-0 w-3 h-3 rounded-full border-2 border-brand-light dark:border-brand-dark ${isPagerSynced ? 'bg-emerald-500' : 'bg-rose-500 animate-pulse'}`}></span>
              )}
          </button>
        </motion.div>
      </div>

      {/* Main Content - Scrollable & Responsive */}
      <div className="flex-1 overflow-y-auto w-full z-0">
        <div className="min-h-full flex flex-col justify-center items-center text-center p-6 pt-[calc(env(safe-area-inset-top,0px)+6rem)] pb-20 gap-4 landscape:gap-2">
          
          {/* Logo */}
          <motion.div 
            initial={{ scale: 0.8, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 200, damping: 20 }}
            className="relative group cursor-pointer mb-2 landscape:mb-0"
            onClick={handleLogoClick}
          >
            <div className={`absolute inset-0 rounded-full transition-all duration-500 opacity-20 ${isOfflineMode ? 'bg-amber-500/20 group-hover:bg-amber-500/30' : 'bg-brand-accent/10 group-hover:bg-brand-accent/20'}`} />
            
            <motion.svg 
              whileHover={{ rotate: 5, scale: 1.05 }}
              className="w-24 h-24 md:w-44 md:h-44 lg:w-52 lg:h-52 landscape:w-16 landscape:h-16 relative z-10 drop-shadow-xl transition-all duration-300" 
              viewBox="0 0 512 512" 
              fill="none" 
              xmlns="http://www.w3.org/2000/svg"
            >
               <defs>
                  <linearGradient id="logoGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor={isOfflineMode ? "#f59e0b" : "#34d399"} />
                      <stop offset="100%" stopColor={isOfflineMode ? "#d97706" : "#059669"} />
                  </linearGradient>
              </defs>
              <path id="homeZapPath" d="M 280 40 L 90 290 H 260 L 230 472 L 420 220 H 250 L 280 40 Z" stroke="url(#logoGrad)" strokeWidth="20" strokeLinecap="round" strokeLinejoin="round" />
            </motion.svg>
          </motion.div>
          
          <motion.div
            initial={{ y: 20, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ delay: 0.1 }}
          >
            <h1 className="text-5xl md:text-7xl lg:text-8xl landscape:text-4xl font-black tracking-tight text-transparent bg-clip-text bg-gradient-to-br from-brand-textDark to-slate-400 dark:from-white dark:to-slate-400 mb-2 font-sans transition-all duration-300">
              الآن
            </h1>
            <p className="text-lg md:text-xl lg:text-2xl landscape:text-base font-bold transition-colors duration-300 flex flex-col items-center justify-center gap-1">
                {isOfflineMode ? (
                  <>
                    <span className="text-amber-500">وضع الشبكة المحلية</span>
                    {localIP && (
                      <span className="text-[10px] font-mono opacity-50 flex items-center gap-1">
                        <Globe size={10} />
                        {localIP}
                      </span>
                    )}
                  </>
                ) : <span className="text-brand-muted">{APP_TAGLINE}</span>}
            </p>
          </motion.div>
          
          {!isOfflineMode && (
              <motion.div 
                initial={{ scale: 0.9, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ delay: 0.2 }}
                className={`px-4 py-2 rounded-full text-xs md:text-sm font-black flex items-center gap-2 ${
                  pagerMode === PagerMode.OFF 
                    ? 'bg-slate-200 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border border-slate-300 dark:border-slate-700' 
                    : pagerCode 
                      ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20' 
                      : 'bg-slate-200 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                }`}
              >
                  {pagerMode === PagerMode.OFF ? (
                      <>
                          <PowerOff size={14} />
                          <span>{pagerCode ? `جهازك متوقف عن استقبال التنبيهات باسم: ` : `جهازك متوقف عن استقبال أي تنبيهات حالياً`} {pagerCode && <span className="font-mono text-sm underline">{pagerCode}</span>}</span>
                      </>
                  ) : pagerCode ? (
                      <>
                          <CheckCircle2 size={14} />
                          <span>{TEXTS.HOME.PAGER_ACTIVE} <span className="font-mono text-sm underline">{pagerCode}</span></span>
                      </>
                  ) : (
                      <>
                          <Bell size={14} />
                          <span>{TEXTS.HOME.PAGER_NOT_SET}</span>
                      </>
                  )}
              </motion.div>
          )}

          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.3 }}
            className="flex flex-col items-center gap-2 landscape:gap-1 text-brand-muted/80 text-sm md:text-base font-bold mt-2 landscape:mt-0"
          >
              <div className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 md:w-5 md:h-5" />
                  <span>مشفر من الطرف إلى الطرف</span>
              </div>
              {isOfflineMode && (
                   <div className="flex items-center gap-2 text-amber-500 animate-pulse">
                      <WifiOff className="w-4 h-4 md:w-5 md:h-5" />
                      <span>يعمل بدون اتصال بالإنترنت</span>
                  </div>
              )}
          </motion.div>

          {/* Buttons Grid */}
          <motion.div 
            initial={{ y: 20, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ delay: 0.4 }}
            className={`grid gap-4 md:gap-6 w-full mt-6 md:mt-12 max-w-md md:max-w-2xl lg:max-w-4xl mx-auto ${isOfflineMode ? 'grid-cols-1' : 'grid-cols-2'}`}
          >
            {isOfflineMode ? (
              <Button 
                onClick={() => { setOfflineModeType('devices'); onHost(); }} 
                fullWidth 
                orientation="vertical" 
                icon={<Smartphone size={24} className="w-6 h-6 md:w-10 md:h-10 lg:w-12 lg:h-12 !text-amber-950" />}
                className="h-32 md:h-52 lg:h-64 landscape:h-24 landscape:py-2 landscape:gap-1 landscape:[&>span]:text-base text-xl md:text-3xl font-black shadow-lg transition-all duration-300 !bg-amber-500 hover:!bg-amber-600 !text-amber-950 !shadow-[0_0_20px_rgba(245,158,11,0.35)] [&>span]:text-xl md:[&>span]:text-3xl"
              >
                الأجهزة المتوفرة
              </Button>
            ) : (
              <>
                <Button 
                  onClick={onHost} 
                  fullWidth 
                  orientation="vertical" 
                  icon={<Radio size={24} className="w-6 h-6 md:w-10 md:h-10 lg:w-12 lg:h-12" />}
                  className="h-32 md:h-52 lg:h-64 landscape:h-24 landscape:py-2 landscape:gap-1 landscape:[&>span]:text-base text-xl md:text-3xl font-black shadow-lg transition-all duration-300 shadow-emerald-500/20 [&>span]:text-xl md:[&>span]:text-3xl"
                >
                  {TEXTS.HOME.HOST_BTN}
                </Button>
                
                <Button 
                  onClick={onJoin} 
                  variant="secondary" 
                  fullWidth 
                  orientation="vertical" 
                  icon={<Zap size={24} className="w-6 h-6 md:w-10 md:h-10 lg:w-12 lg:h-12" />}
                  className="h-32 md:h-52 lg:h-64 landscape:h-24 landscape:py-2 landscape:gap-1 landscape:[&>span]:text-base text-xl md:text-3xl font-black transition-all duration-300 [&>span]:text-xl md:[&>span]:text-3xl"
                >
                  {TEXTS.HOME.JOIN_BTN}
                </Button>
              </>
            )}
          </motion.div>

          {isOfflineMode && (
            <motion.button
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.5 }}
              onClick={() => setShowHotspotHelp(true)}
              className="mt-4 text-amber-500 font-bold text-sm underline underline-offset-4 hover:text-amber-600 transition-colors"
            >
              كيف أتصل بدون راوتر؟
            </motion.button>
          )}
        </div>
      </div>

      <motion.div 
        initial={{ y: 20, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ delay: 0.5 }}
        className="absolute bottom-0 left-0 right-0 h-10 bg-brand-lightSurface dark:bg-brand-surface/50 border-t border-slate-200 dark:border-white/5 flex items-center"
      >
        <div className="marquee-container">
           <div className="marquee-track">
              {marqueeContent}
              {marqueeContent}
           </div>
        </div>
      </motion.div>
      
      {isSettingsOpen && <SettingsModal onClose={() => setIsSettingsOpen(false)} />}

      {/* Admin Login Modal */}
      <AnimatePresence>
        {showAdminLogin && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[10000] bg-black/95 flex items-center justify-center p-6"
          >
            <motion.div 
              initial={{ scale: 0.9, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.9, y: 20 }}
              className="bg-brand-surface border border-slate-800 w-full max-w-sm rounded-[2.5rem] p-8 space-y-6 shadow-2xl text-center"
            >
              <div className="w-16 h-16 bg-purple-500/10 rounded-3xl flex items-center justify-center mx-auto text-purple-500">
                <Lock size={32} />
              </div>
              <div>
                <h3 className="text-xl font-black text-white">منطقة المطورين</h3>
                <p className="text-xs text-slate-500">يرجى إدخال كلمة المرور للمتابعة</p>
              </div>

              <div className="relative">
                <input 
                  type="password"
                  value={adminPassword}
                  onChange={(e) => setAdminPassword(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleAdminLogin()}
                  placeholder="كلمة المرور"
                  className={`w-full bg-black/40 border-2 rounded-2xl p-4 text-center text-white font-black focus:outline-none transition-all ${loginError ? 'border-rose-500 animate-shake' : 'border-slate-800 focus:border-purple-500'}`}
                  autoFocus
                />
                <Key className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-600" size={18} />
              </div>

              <div className="flex gap-3">
                <button 
                  onClick={() => { setShowAdminLogin(false); setAdminPassword(''); }}
                  className="flex-1 py-4 rounded-2xl bg-slate-800 text-white font-black text-sm"
                >
                  إلغاء
                </button>
                <button 
                  onClick={handleAdminLogin}
                  className="flex-1 py-4 rounded-2xl bg-purple-600 text-white font-black text-sm shadow-lg shadow-purple-900/40"
                >
                  دخول
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
          {showHotspotHelp && (
              <motion.div 
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="fixed inset-0 z-[10000] bg-slate-900/95 flex items-center justify-center p-6 overflow-y-auto"
              >
                  <div className="bg-white dark:bg-slate-800 w-full max-w-md rounded-[2.5rem] p-8 space-y-6 relative shadow-2xl">
                      <button 
                          onClick={() => setShowHotspotHelp(false)}
                          className="absolute top-6 left-6 p-2 rounded-full bg-slate-100 dark:bg-slate-700 text-slate-500"
                      >
                          <X size={20} />
                      </button>

                      <div className="text-center space-y-2 pt-4">
                          <div className="w-16 h-16 bg-amber-500/10 rounded-3xl flex items-center justify-center mx-auto text-amber-500">
                              <Wifi size={32} />
                          </div>
                          <h2 className="text-2xl font-black text-slate-800 dark:text-white">الاتصال بدون راوتر</h2>
                          <p className="text-sm text-slate-500">يمكنك ربط الأجهزة مباشرة باستخدام نقطة الاتصال</p>
                      </div>

                      <div className="space-y-4">
                          <div className="flex gap-4 p-4 bg-slate-50 dark:bg-slate-900/50 rounded-2xl border border-slate-100 dark:border-slate-700">
                              <div className="w-8 h-8 rounded-full bg-amber-500 text-white flex items-center justify-center font-bold shrink-0">1</div>
                              <p className="text-sm text-slate-600 dark:text-slate-300 font-bold">قم بتفعيل <span className="text-amber-500">نقطة الاتصال (Hotspot)</span> في أحد الجهازين.</p>
                          </div>
                          <div className="flex gap-4 p-4 bg-slate-50 dark:bg-slate-900/50 rounded-2xl border border-slate-100 dark:border-slate-700">
                              <div className="w-8 h-8 rounded-full bg-amber-500 text-white flex items-center justify-center font-bold shrink-0">2</div>
                              <p className="text-sm text-slate-600 dark:text-slate-300 font-bold">اتصل بشبكة الـ Wi-Fi الخاصة بالجهاز الأول من الجهاز الثاني.</p>
                          </div>
                          <div className="flex gap-4 p-4 bg-slate-50 dark:bg-slate-900/50 rounded-2xl border border-slate-100 dark:border-slate-700">
                              <div className="w-8 h-8 rounded-full bg-amber-500 text-white flex items-center justify-center font-bold shrink-0">3</div>
                              <p className="text-sm text-slate-600 dark:text-slate-300 font-bold">افتح التطبيق في الجهازين وستظهر الأجهزة لبعضها تلقائياً.</p>
                          </div>
                      </div>

                      <div className="pt-4 space-y-3">
                          <div className="grid grid-cols-2 gap-3">
                              <Button 
                                  onClick={openHotspotSettings}
                                  fullWidth
                                  className="py-4 bg-amber-500 hover:bg-amber-600 text-white shadow-lg shadow-amber-500/20 text-sm"
                                  icon={<Settings size={18} />}
                              >
                                  إعدادات الهوتسبوت
                              </Button>
                              <Button 
                                  onClick={openWifiSettings}
                                  fullWidth
                                  className="py-4 bg-slate-800 hover:bg-slate-900 text-white shadow-lg shadow-slate-800/20 text-sm"
                                  icon={<Wifi size={18} />}
                              >
                                  إعدادات الواي فاي
                              </Button>
                          </div>
                          <Button 
                              onClick={() => setShowHotspotHelp(false)}
                              variant="secondary"
                              fullWidth
                              className="py-4"
                          >
                              فهمت ذلك
                          </Button>
                      </div>
                  </div>
              </motion.div>
          )}
      </AnimatePresence>
    </div>
  );
});
