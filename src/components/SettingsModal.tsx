import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { TEXTS, RINGTONE_TEMPLATES } from '../constants';
import { adminService } from '../services/adminService';
import { Button } from './Button';
import { X, Save, BellRing, ToggleLeft, ToggleRight, Play, Square, Check, MessageSquare, Music, Upload, AlertCircle, Shield, Camera, Mic, Bell, Image as ImageIcon, Info, User, Settings2, Palette, Loader2, Zap, Globe, ChevronDown, ChevronRight, Mail, ExternalLink, HelpCircle, Laptop, WifiOff } from 'lucide-react';
import { RingtoneType } from '../types';
import { SignalingManager } from '../services/SignalingManager';
import { getDeviceId } from '../utils/device';
import { settingsService } from '../services/SettingsService';
import { useAppContext } from '../contexts/AppContext';
import { Capacitor } from '@capacitor/core';
import { SettingsAccountTab, SettingsAppearanceTab, SettingsNotificationsTab, SettingsAboutTab } from './settings/SettingsTabs';

interface SettingsModalProps {
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({ onClose }) => {
  const { isDark: appIsDark, setIsDark: setAppIsDark, showToast } = useAppContext();
  const [expandedSection, setExpandedSection] = useState<string | null>('account');
  const [pagerCode, setPagerCode] = useState(settingsService.get('pagerCode') || '');
  const [offlinePassword, setOfflinePassword] = useState(settingsService.get('offlinePassword') || '');
  const [localIsDark, setLocalIsDark] = useState(appIsDark);
  const [msgSound, setMsgSound] = useState(settingsService.get('msgSound'));
  const [offlineBackgroundMode, setOfflineBackgroundMode] = useState(settingsService.get('offlineBackgroundMode'));
  const [onlineBackgroundMode, setOnlineBackgroundMode] = useState(settingsService.get('onlineBackgroundMode') !== false); // Default to true
  const [showChatPreview, setShowChatPreview] = useState(settingsService.get('showChatPreview'));
  const [selectedRingtone, setSelectedRingtone] = useState<RingtoneType>(settingsService.get('ringtoneTemplate') as RingtoneType || 'alaan');
  const [chatBackground, setChatBackground] = useState<string | null>(settingsService.get('chatBackground'));
  const [pagerSchedule, setPagerSchedule] = useState(() => {
      const saved = settingsService.get('pagerSchedule');
      if (saved && typeof saved === 'object' && saved.days) {
          return saved;
      }
      return { enabled: false, days: { '0': [], '1': [], '2': [], '3': [], '4': [], '5': [], '6': [] } };
  });
  const [isSaving, setIsSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [playingPreview, setPlayingPreview] = useState<string | null>(null);
  const [activeFaq, setActiveFaq] = useState<number | null>(null);
  const [showUserGuide, setShowUserGuide] = useState(false);
  const [showFeedbackForm, setShowFeedbackForm] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState('');
  const [isSendingFeedback, setIsSendingFeedback] = useState(false);
  const signalingRef = useRef<SignalingManager | null>(null);

  useEffect(() => {
    if (!signalingRef.current) {
        signalingRef.current = new SignalingManager();
    }
  }, []);
  
  // Permissions State
  const [permissions, setPermissions] = useState({
      camera: false,
      mic: false,
      notifications: false
  });
  const [notifSupported, setNotifSupported] = useState(true);

  // Custom Ringtone State
  const [customAudioData, setCustomAudioData] = useState<string | null>(settingsService.get('customRingtoneData'));
  const [fileError, setFileError] = useState<string | null>(null);

  const previewIntervalRef = useRef<number | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const activeSourceNodeRef = useRef<AudioBufferSourceNode | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    checkPermissions();
    return () => stopPreview();
  }, []);

  const checkPermissions = async () => {
      try {
          // Check Notifications
          let isNotifGranted = false;
          if ('Notification' in window) {
              isNotifGranted = Notification.permission === 'granted';
          }

          // Check Media (This is tricky in browser, we basically just check if we can enumerate devices or if we have a stream history)
          // For UX, we will assume false unless we successfully 'request' it again or browser reports 'granted' via Permissions API
          let isCamGranted = false;
          let isMicGranted = false;

          try {
              if (navigator.permissions) {
                  const camQuery = await navigator.permissions.query({ name: 'camera' as any });
                  isCamGranted = camQuery.state === 'granted';
                  const micQuery = await navigator.permissions.query({ name: 'microphone' as any });
                  isMicGranted = micQuery.state === 'granted';
              }
          } catch(e) {
              // Fallback or ignore if permissions API not supported
          }

          setPermissions({
              camera: isCamGranted,
              mic: isMicGranted,
              notifications: isNotifGranted
          });
      } catch (e) {
          console.error("Error checking permissions", e);
      }
  };

  const requestMediaPermission = async (type: 'video' | 'audio') => {
      try {
          const constraints = type === 'video' ? { video: true } : { audio: true };
          const stream = await navigator.mediaDevices.getUserMedia(constraints);
          stream.getTracks().forEach(t => t.stop());
          // Update state
          setPermissions(prev => ({ ...prev, [type === 'video' ? 'camera' : 'mic']: true }));
      } catch (e) {
          console.error(`Failed to get ${type} permission`, e);
          // In a real app, you might want to direct them to system settings if permission is 'denied'
      }
  };

  const requestNotifPermission = async () => {
      if (!notifSupported || !('Notification' in window)) return;
      try {
          const permission = await Notification.requestPermission();
          setPermissions(prev => ({ ...prev, notifications: permission === 'granted' }));
      } catch (e) {
          console.error("Error requesting notification permission", e);
      }
  };

  const handleSave = async () => {
    if (isSaving) return;
    setIsSaving(true);

    try {
        const oldCode = settingsService.get('pagerCode');
        const newCode = pagerCode.trim();
        const deviceId = await getDeviceId();
        
        if (!newCode) {
            // If clearing the code
            if (oldCode && signalingRef.current) {
                try {
                    await signalingRef.current.unregisterPagerCode(oldCode);
                } catch (e) {
                    console.warn("Failed to unregister old code from Firebase", e);
                }
            }
            await settingsService.remove('pagerCode');
            await settingsService.set('isPagerCodeSynced', true);
            
            // Update other settings
            await applyOtherSettings();
            setSaved(true);
            showToast(TEXTS.SETTINGS.SAVED, 'success');
            setTimeout(() => { setSaved(false); onClose(); }, 800);
            return;
        }

        if (newCode.length < 3) {
            showToast("الكود يجب أن يكون 3 أحرف على الأقل", 'error');
            setIsSaving(false);
            return;
        }

        // 1. Check for conflicts and ownership
        if (signalingRef.current) {
            try {
                const { status, deviceId: existingDeviceId } = await signalingRef.current.checkPagerStatus(newCode);
                
                // If the code exists and is owned by another device, block it
                if (existingDeviceId && existingDeviceId !== deviceId) {
                    const suggestions = [
                        `${newCode}${Math.floor(Math.random() * 99)}`,
                        `${newCode}_${deviceId.substring(0, 3)}`,
                        `user_${Math.floor(Math.random() * 1000)}`
                    ];
                    showToast(`هذا الكود محجوز. جرب: ${suggestions.join(', ')}`, 'error');
                    setIsSaving(false);
                    return;
                }
                
                // If it's online/busy by someone else
                if ((status === 'online' || status === 'busy') && existingDeviceId !== deviceId) {
                    showToast("هذا الكود مستخدم حالياً من قبل شخص آخر", 'error');
                    setIsSaving(false);
                    return;
                }
            } catch (e) {
                console.warn("Availability check failed (offline?), proceeding with local save", e);
            }
        }
        
        // 2. Attempt Firebase registration with a timeout/delay logic
        let isSynced = false;
        const firebaseSavePromise = (async () => {
            if (signalingRef.current) {
                if (oldCode && oldCode !== newCode) {
                    try { await signalingRef.current.unregisterPagerCode(oldCode); } catch(e){}
                }
                const result = await signalingRef.current.registerPagerCode(newCode, deviceId);
                if (!result.success && result.error === 'TAKEN') {
                    showToast(`هذا الكود محجوز. جرب: ${result.suggestion}`, 'error');
                    return 'TAKEN';
                }
                return result.success;
            }
            return false;
        })();

        // Race the firebase save against a 10-second timeout for the "fallback" requirement
        const timeoutPromise = new Promise<any>((resolve) => setTimeout(() => resolve('TIMEOUT'), 10000));
        
        try {
            const result = await Promise.race([firebaseSavePromise, timeoutPromise]);
            if (result === 'TAKEN') {
                setIsSaving(false);
                return;
            }
            isSynced = result === true;
            if (!isSynced) {
                console.warn("Firebase registration timed out or failed, will sync later.");
            }
        } catch (e) {
            console.error("Firebase registration error:", e);
            isSynced = false;
        }

        // 3. Save locally (The fallback)
        await settingsService.set('isPagerCodeSynced', isSynced);
        await settingsService.set('pagerCode', newCode);
        await settingsService.set('offlineUserName', newCode);
        await settingsService.set('offlinePassword', offlinePassword.trim() || null);
        if (isSynced) {
            await settingsService.set('lastSyncDate', new Date().toISOString());
        }
        
        await applyOtherSettings();
        
        setSaved(true);
        showToast(isSynced ? TEXTS.SETTINGS.SAVED : "تم الحفظ محلياً (سيتم المزامنة عند توفر الإنترنت)", isSynced ? 'success' : 'info');
        setTimeout(() => {
            setSaved(false);
            onClose();
        }, 800);
    } catch (error) {
        console.error('Error saving settings:', error);
        showToast('حدث خطأ أثناء حفظ الإعدادات', 'error');
    } finally {
        setIsSaving(false);
    }
  };

  const applyOtherSettings = async () => {
    // Update theme if changed
    if (localIsDark !== appIsDark) {
        setAppIsDark(localIsDark);
    }

    await settingsService.set('msgSound', msgSound);
    await settingsService.set('showChatPreview', showChatPreview);
    await settingsService.set('offlineBackgroundMode', offlineBackgroundMode);
    await settingsService.set('onlineBackgroundMode', onlineBackgroundMode);
    await settingsService.set('ringtoneTemplate', selectedRingtone);
    
    if (selectedRingtone === 'custom' && customAudioData) {
        await settingsService.set('customRingtoneData', customAudioData);
    }

    if (chatBackground) {
        await settingsService.set('chatBackground', chatBackground);
    } else {
        await settingsService.remove('chatBackground');
    }
    
    await settingsService.set('pagerSchedule', pagerSchedule);
    
    // Sync schedule to native layer
    try {
        if (Capacitor.isNativePlatform()) {
            const NativeUdp = (Capacitor as any).Plugins.NativeUdp;
            if (NativeUdp) {
                await NativeUdp.setSchedule({ schedule: JSON.stringify(pagerSchedule) });
            }
        }
    } catch (e) {
        console.error("Failed to sync schedule to native", e);
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      setFileError(null);
      
      if (!file) return;

      // Limit size to 2MB (localStorage is ~5MB total, we want to be safe)
      if (file.size > 2 * 1024 * 1024) {
          setFileError(TEXTS.SETTINGS.ERR_FILE_LARGE);
          return;
      }

      const reader = new FileReader();
      reader.onload = (event) => {
          if (event.target?.result) {
              setCustomAudioData(event.target.result as string);
              // Auto select custom type
              setSelectedRingtone('custom');
          }
      };
      reader.readAsDataURL(file);
  };

  const handleBgSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;

      if (file.size > 2 * 1024 * 1024) {
          setFileError("حجم الصورة كبير جداً (الحد الأقصى 2 ميجابايت)");
          return;
      }

      const reader = new FileReader();
      reader.onload = (event) => {
          if (event.target?.result) {
              setChatBackground(event.target.result as string);
          }
      };
      reader.readAsDataURL(file);
  };

  const stopPreview = () => {
      if (previewIntervalRef.current) clearInterval(previewIntervalRef.current);
      if (activeSourceNodeRef.current) {
          try { activeSourceNodeRef.current.stop(); } catch(e){}
          activeSourceNodeRef.current = null;
      }
      if (audioContextRef.current) {
          try { audioContextRef.current.close(); } catch(e){}
      }
      audioContextRef.current = null;
      setPlayingPreview(null);
  };

  const playPreview = async (templateId: string) => {
      // Stop any current playing sound
      stopPreview();
      
      const template = RINGTONE_TEMPLATES.find(t => t.id === templateId);
      if (!template) return;

      setPlayingPreview(templateId);

      try {
          const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
          const ctx = new AudioCtx();
          audioContextRef.current = ctx;

          // CRITICAL FOR ANDROID: Resume context immediately
          if (ctx.state === 'suspended') {
              await ctx.resume();
          }

          // --- CUSTOM FILE LOGIC ---
          if (template.soundConfig.waveType === 'custom') {
              if (!customAudioData) {
                  stopPreview();
                  return; 
              }
              
              const response = await fetch(customAudioData);
              const arrayBuffer = await response.arrayBuffer();
              const audioBuffer = await ctx.decodeAudioData(arrayBuffer);
              
              const source = ctx.createBufferSource();
              source.buffer = audioBuffer;
              source.connect(ctx.destination);
              
              // Only loop for preview if it's very short, otherwise just play once for preview
              if (audioBuffer.duration < 2) source.loop = true;
              
              source.start(0);
              activeSourceNodeRef.current = source;
              
              source.onended = () => {
                 if (playingPreview === templateId) stopPreview();
              };

              return;
          }

          // --- SYNTHETIC TONE LOGIC ---
          const playTone = () => {
             if (!ctx || ctx.state === 'closed') return;
             const t = ctx.currentTime;
             const osc = ctx.createOscillator();
             const gain = ctx.createGain();
             
             // Cast to generic OscillatorType because 'custom' is in our config but not WebAudio
             osc.type = template.soundConfig.waveType as OscillatorType;
             osc.connect(gain);
             gain.connect(ctx.destination);

             osc.frequency.setValueAtTime(template.soundConfig.baseFreq, t);
             
             if (template.soundConfig.ramp === 'exponential') {
                osc.frequency.exponentialRampToValueAtTime(template.soundConfig.targetFreq, t + template.soundConfig.duration);
             } else if (template.soundConfig.ramp === 'linear') {
                osc.frequency.linearRampToValueAtTime(template.soundConfig.targetFreq, t + template.soundConfig.duration);
             }

             gain.gain.setValueAtTime(0, t);
             gain.gain.linearRampToValueAtTime(0.3, t + 0.05); // Attack
             
             if (template.soundConfig.ramp === 'none') {
                 gain.gain.setValueAtTime(0.3, t + template.soundConfig.duration);
             } else {
                 gain.gain.exponentialRampToValueAtTime(0.001, t + template.soundConfig.duration);
             }

             osc.start(t);
             osc.stop(t + template.soundConfig.duration + 0.1);
          };

          playTone();
          let count = 0;
          previewIntervalRef.current = window.setInterval(() => {
              count++;
              if (count >= 3) { 
                  stopPreview();
              } else {
                  playTone();
              }
          }, template.soundConfig.interval);

      } catch (e) {
          console.error("Audio Error:", e);
          stopPreview();
      }
  };

  return (
    <div className="absolute inset-0 z-[60] flex items-center justify-center bg-black/80 animate-fade-in p-4 sm:p-6">
      <div className="bg-white dark:bg-brand-surface border border-slate-200 dark:border-slate-700 w-full max-w-md rounded-[2.5rem] shadow-2xl relative flex flex-col max-h-[90vh] overflow-hidden">
        
        {/* Header */}
        <div className="p-6 pb-4 flex items-center justify-between border-b border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-amber-500 text-white flex items-center justify-center shadow-lg shadow-amber-500/20">
                    <Settings2 size={20} />
                </div>
                <div>
                    <h3 className="text-lg font-black text-slate-800 dark:text-white leading-tight">{TEXTS.SETTINGS.TITLE}</h3>
                    <p className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest">تخصيص تجربتك</p>
                </div>
            </div>
            <button onClick={onClose} className="p-2 text-slate-400 hover:text-slate-600 dark:hover:text-white transition-colors">
                <X size={24} />
            </button>
        </div>

        {/* Content Area */}
        <div className="flex-1 overflow-y-auto no-scrollbar p-4 space-y-3">
            <SettingsAccountTab 
                expandedSection={expandedSection} setExpandedSection={setExpandedSection}
                pagerCode={pagerCode} setPagerCode={setPagerCode}
                offlinePassword={offlinePassword} setOfflinePassword={setOfflinePassword}
                permissions={permissions} requestMediaPermission={requestMediaPermission}
                notifSupported={notifSupported} requestNotifPermission={requestNotifPermission}
            />

            <SettingsAppearanceTab 
                expandedSection={expandedSection} setExpandedSection={setExpandedSection}
                localIsDark={localIsDark} setLocalIsDark={setLocalIsDark}
                chatBackground={chatBackground} setChatBackground={setChatBackground} handleBgSelect={handleBgSelect}
            />

            <SettingsNotificationsTab 
                expandedSection={expandedSection} setExpandedSection={setExpandedSection}
                msgSound={msgSound} setMsgSound={setMsgSound}
                showChatPreview={showChatPreview} setShowChatPreview={setShowChatPreview}
                offlineBackgroundMode={offlineBackgroundMode} setOfflineBackgroundMode={setOfflineBackgroundMode}
                onlineBackgroundMode={onlineBackgroundMode} setOnlineBackgroundMode={setOnlineBackgroundMode}
                pagerSchedule={pagerSchedule} setPagerSchedule={setPagerSchedule}
                selectedRingtone={selectedRingtone} setSelectedRingtone={setSelectedRingtone}
                playingPreview={playingPreview} playPreview={playPreview} stopPreview={stopPreview}
                customAudioData={customAudioData} handleFileSelect={handleFileSelect} fileInputRef={fileInputRef}
            />

            <SettingsAboutTab 
                expandedSection={expandedSection} setExpandedSection={setExpandedSection}
                activeFaq={activeFaq} setActiveFaq={setActiveFaq}
                showUserGuide={showUserGuide} setShowUserGuide={setShowUserGuide}
                setShowFeedbackForm={setShowFeedbackForm}
            />
        </div>

        {/* Footer Actions */}
        <div className="p-6 bg-slate-50 dark:bg-black/20 border-t border-slate-100 dark:border-slate-800">
            <Button 
                onClick={handleSave} 
                fullWidth 
                disabled={isSaving}
                icon={isSaving ? <Loader2 className="animate-spin" /> : saved ? undefined : <Save />}
                className={`h-14 rounded-2xl text-base font-black shadow-lg transition-all active:scale-95 ${saved ? 'bg-emerald-500 hover:bg-emerald-500 shadow-emerald-500/20 !text-white' : 'bg-slate-800 dark:bg-white !text-white dark:!text-slate-900 shadow-slate-800/20'}`}
            >
                {isSaving ? 'جاري الحفظ...' : saved ? TEXTS.SETTINGS.SAVED : TEXTS.SETTINGS.SAVE}
            </Button>
        </div>
      </div>

      {/* Feedback Form Overlay */}
      <AnimatePresence>
        {showFeedbackForm && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 z-[100] bg-black/90 flex items-center justify-center p-6"
          >
            <motion.div 
              initial={{ scale: 0.9, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.9, y: 20 }}
              className="bg-white dark:bg-brand-surface w-full max-w-sm rounded-[2.5rem] p-8 space-y-6 shadow-2xl"
            >
              <div className="text-center space-y-2">
                <div className="w-16 h-16 bg-amber-500/10 rounded-3xl flex items-center justify-center mx-auto text-amber-500">
                  <MessageSquare size={32} />
                </div>
                <h3 className="text-xl font-black text-slate-800 dark:text-white">تواصل مع المطور</h3>
                <p className="text-xs text-slate-500">رأيك يهمنا لتطوير التطبيق</p>
              </div>

              <div className="p-3 bg-blue-500/5 border border-blue-500/10 rounded-xl flex gap-3 items-start">
                <Shield size={16} className="text-blue-500 shrink-0 mt-0.5" />
                <p className="text-[10px] font-bold text-slate-500 leading-relaxed">
                  تنبيه: سيتم حفظ رسالتك في قاعدة بيانات مشفرة ليتمكن فريق التطوير من الاطلاع عليها وتحسين الخدمة.
                </p>
              </div>

              <textarea 
                value={feedbackMsg}
                onChange={(e) => setFeedbackMsg(e.target.value)}
                placeholder="اكتب رسالتك هنا..."
                className="w-full h-32 bg-slate-50 dark:bg-black/20 border-2 border-slate-100 dark:border-slate-800 rounded-2xl p-4 text-sm font-bold text-slate-700 dark:text-white focus:outline-none focus:border-amber-500 transition-all resize-none"
              />

              <div className="flex gap-3">
                <button 
                  onClick={() => setShowFeedbackForm(false)}
                  className="flex-1 py-4 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-500 font-black text-sm"
                >
                  إلغاء
                </button>
                <button 
                  disabled={!feedbackMsg.trim() || isSendingFeedback}
                  onClick={async () => {
                    setIsSendingFeedback(true);
                    try {
                      await adminService.sendFeedback(pagerCode || 'مستخدم مجهول', feedbackMsg);
                      showToast('تم إرسال رسالتك بنجاح، شكراً لك!', 'success');
                      setFeedbackMsg('');
                      setShowFeedbackForm(false);
                    } catch (e) {
                      showToast('فشل الإرسال، حاول لاحقاً', 'error');
                    } finally {
                      setIsSendingFeedback(false);
                    }
                  }}
                  className="flex-1 py-4 rounded-2xl bg-amber-500 text-white font-black text-sm shadow-lg shadow-amber-500/20 disabled:opacity-50"
                >
                  {isSendingFeedback ? 'جاري الإرسال...' : 'إرسال'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};