import React, { useState, useEffect, useRef } from 'react';
import { saveFile, shareImage } from '../utils/fileUtils';
import { QRCodeCanvas } from 'qrcode.react';
import { TEXTS } from '../constants';
import { Button } from '../components/Button';
import { AppView } from '../types';
import { encryptSessionData } from '../utils/crypto';
import { Loader2, PhoneIncoming, X, Lock, Play, Clock, Search, RefreshCw, BellRing, PhoneOutgoing, CheckCircle2, AlertCircle, PhoneMissed, PhoneOff, Copy, ExternalLink, Download } from 'lucide-react';

import { useAppContext } from '../contexts/AppContext';

interface HostViewProps {
  viewMode: AppView;
  onStartHosting: (password: string) => Promise<void>;
  sessionPassword?: string;
  localStream?: MediaStream;
  onCancel: (deleteFromFirebase?: boolean) => void;
  onAccept: () => void;
  onReject: () => void;
  isReady: boolean;
  onRingFriend?: (code: string, sessionId: string, callbacks?: { onConnected?: () => void, onRetry?: () => void, onAck?: () => void, onFailed?: () => void, onAutoEnd?: () => void }) => void;
  onCancelRing?: () => void;
}

type PagerStatus = 'idle' | 'sending' | 'retrying' | 'ringing' | 'delivered' | 'failed' | 'busy';

export const HostView = React.memo(({ 
  viewMode, onStartHosting, sessionPassword, localStream, onCancel, onAccept, onReject, isReady, onRingFriend, onCancelRing
}: HostViewProps) => {
  const { showToast } = useAppContext();
  const localVideoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    let previewStream: MediaStream | null = null;
    if (localVideoRef.current && localStream) {
        const videoTrack = localStream.getVideoTracks()[0];
        if (videoTrack) {
            previewStream = new MediaStream([videoTrack.clone()]);
            previewStream.getVideoTracks()[0].enabled = true;
            localVideoRef.current.srcObject = previewStream;
        } else {
            localVideoRef.current.srcObject = localStream;
        }
        localVideoRef.current.play().catch(e => console.warn("Preview play failed", e));
    }
    return () => {
        if (previewStream) {
            previewStream.getTracks().forEach(t => t.stop());
        }
    };
  }, [localStream, isReady]);
  const [passwordInput, setPasswordInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retryMode, setRetryMode] = useState(false);
  // Set timeout to 5 minutes (300 seconds)
  const [timeLeft, setTimeLeft] = useState(300);
  
  const [pagerCode, setPagerCode] = useState('');
  const [pagerStatus, setPagerStatus] = useState<PagerStatus>('idle');
  const [pagerError, setPagerError] = useState<string | null>(null);
  const [showShareModal, setShowShareModal] = useState(false);
  const qrContainerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isReady && viewMode !== AppView.HOST_INCOMING) {
        setTimeout(() => inputRef.current?.focus(), 300);
    }
  }, [isReady, viewMode]);

  useEffect(() => {
    if (viewMode === AppView.HOST_WAITING && isReady) {
      const interval = setInterval(() => setTimeLeft(p => Math.max(0, p - 1)), 1000);
      return () => clearInterval(interval);
    }
  }, [viewMode, isReady]);

  // Auto-cancel when time runs out
  useEffect(() => {
      if (timeLeft === 0 && viewMode === AppView.HOST_WAITING && isReady) {
          // Pass true to delete from Firebase
          onCancel(true);
      }
  }, [timeLeft, viewMode, isReady, onCancel]);

  const handleStart = async (e: React.FormEvent) => {
    e.preventDefault();
    if (passwordInput.trim().length < 6) return setError(TEXTS.HOST.ERR_PASS_SHORT);
    
    setLoading(true);
    setError(null);

    try {
        await onStartHosting(passwordInput);
        // Set a timeout to warn user if no one joins
        setTimeout(() => {
           console.log("Hosting for 30 seconds with no joiner yet.");
        }, 30000);
    } catch (err: any) {
        setLoading(false);
        setRetryMode(true);
        console.error("HOST_VIEW: Start hosting failed", err);
        
        if (err.message === "ID_TAKEN") {
          setError(TEXTS.ERRORS.ID_TAKEN);
        } else if (err.message?.includes("permission_denied") || err.message?.includes("PERMISSION_DENIED")) {
          setError("فشل الوصول لقاعدة البيانات. تحقق من إعدادات الحماية.");
        } else if (!navigator.onLine) {
          setError(TEXTS.ERRORS.NO_NET);
        } else {
          // Show the actual error message if it's not a known case
          setError(`فشل بدء الجلسة: ${err.message || 'خطأ غير معروف'}`);
        }
    }
  };

  const handleRingAction = () => {
      if (pagerStatus === 'ringing' || pagerStatus === 'sending' || pagerStatus === 'delivered') {
          if (onCancelRing) {
              onCancelRing();
              setPagerStatus('idle');
          }
          return;
      }

      if (!pagerCode.trim() || !onRingFriend) return;
      
      setPagerStatus('sending');
      setPagerError(null);
      
      onRingFriend(pagerCode.trim(), sessionPassword || '', {
          onConnected: () => {
              setPagerStatus('ringing');
              setPagerError(null);
          },
          onRetry: () => {
              setPagerStatus('retrying');
          },
          onAck: () => {
              // Recipient has received the signal and is ringing
              setPagerStatus('delivered');
          },
          onAutoEnd: () => {
              setPagerStatus(prev => (prev === 'ringing' || prev === 'delivered') ? 'idle' : prev);
          },
          onFailed: (msg?: any) => {
              if (msg === TEXTS.HOST.PAGER_BUSY) {
                  setPagerStatus('busy');
              } else if (msg === TEXTS.HOST.PAGER_DELIVERED) {
                  setPagerStatus('delivered');
              } else {
                  setPagerStatus('failed');
                  setPagerError(msg);
              }
              setTimeout(() => {
                  setPagerStatus('idle');
                  setPagerError(null);
              }, 6000);
          }
      });
  };

  const getPagerButtonContent = () => {
      switch(pagerStatus) {
          case 'sending': return <><Loader2 className="animate-spin" /> {TEXTS.HOST.PAGER_STOP_BTN}</>;
          case 'retrying': return <><Loader2 className="animate-spin text-amber-300" /> {TEXTS.HOST.PAGER_RETRYING}</>;
          case 'ringing': return <><PhoneOff className="animate-pulse" /> {TEXTS.HOST.PAGER_STOP_BTN}</>;
          case 'delivered': return <><PhoneOff className="animate-pulse" /> {TEXTS.HOST.PAGER_STOP_BTN}</>;
          case 'busy': return <><PhoneMissed /> {TEXTS.HOST.PAGER_BUSY}</>;
          case 'failed': return <><RefreshCw /> حاول مرة أخرى</>;
          default: return <><PhoneOutgoing size={18}/> {TEXTS.HOST.PAGER_BTN}</>;
      }
  };

  const getPagerButtonClass = () => {
      if (pagerStatus === 'delivered') return "bg-emerald-600 text-white hover:bg-rose-600";
      if (pagerStatus === 'failed') return "bg-slate-300 dark:bg-slate-700 text-slate-500"; 
      if (pagerStatus === 'busy') return "bg-rose-500 text-white";
      if (pagerStatus === 'retrying') return "bg-amber-600 text-white";
      if (pagerStatus === 'ringing' || pagerStatus === 'sending') return "bg-rose-500 text-white hover:bg-rose-600";
      return "bg-emerald-500";
  };

  const getMainButtonText = () => {
    if (loading) {
      return retryMode 
        ? 'جاري إعادة المحاولة للتهيئة ، انتظر قليلا' 
        : 'جاري التهيئة ، انتظر قليلاً';
    }
    return retryMode ? 'إعادة المحاولة' : 'تهيئة الآن';
  };

  const handleShare = async () => {
    const canvas = qrContainerRef.current?.querySelector('canvas');
    if (canvas) {
      try {
        const url = canvas.toDataURL('image/png');
        await shareImage(url, 'alaan-session-qr.png', 'انضم للجلسة الآن من خلال مسح الرمز');
      } catch (err) {
        console.error("Share failed", err);
      }
    } else {
      // Fallback: Copy link
      navigator.clipboard.writeText(window.location.origin);
      showToast('تم نسخ رابط التطبيق', 'success');
    }
  };

  const handleSaveImage = async () => {
    const canvas = qrContainerRef.current?.querySelector('canvas');
    if (canvas) {
      try {
        const url = canvas.toDataURL('image/png');
        await saveFile(url, `alaan-session-qr.png`, 'image/png', false);
        showToast('تم حفظ رمز الجلسة في جهازك بنجاح عبر تطبيق الآن', 'success');
      } catch (e) {
        console.error("QR Save error:", e);
        showToast('فشل حفظ الصورة', 'error');
      }
    }
  };

  if (viewMode === AppView.HOST_INCOMING) {
    return (
      <div className="flex flex-col h-full bg-slate-100 dark:bg-slate-900 p-6 animate-fade-in text-center justify-center">
        <div className="w-32 h-32 rounded-full bg-brand-accent/20 flex items-center justify-center mx-auto mb-6 animate-pulse">
          <PhoneIncoming size={48} className="text-brand-accent" />
        </div>
        <h2 className="text-3xl font-bold mb-2">{TEXTS.HOST.INCOMING_TITLE}</h2>
        <p className="text-slate-600 dark:text-brand-muted mb-8">{TEXTS.HOST.INCOMING_DESC}</p>
        <div className="space-y-4">
          <Button onClick={onAccept} fullWidth className="py-6 text-xl bg-emerald-500">قبول</Button>
          <Button onClick={onReject} variant="danger" fullWidth>رفض</Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full bg-brand-light dark:bg-brand-dark transition-colors duration-300" style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}>
      {!isReady && (
        <div className="w-full px-6">
          <div className="max-w-sm md:max-w-xl lg:max-w-2xl mx-auto w-full flex items-center pt-6">
            <button onClick={() => onCancel(false)} className="p-2 rounded-full hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-400"><X /></button>
          </div>
        </div>
      )}

      <div className="flex-1 px-6 space-y-8 overflow-y-auto no-scrollbar pb-6 w-full">
        {!isReady ? (
          <div className="flex flex-col items-center space-y-8 animate-fade-in py-10 w-full">
            <div className="w-16 h-16 md:w-20 md:h-20 rounded-2xl bg-brand-accent/10 flex items-center justify-center text-brand-accent"><Lock size={32} className="md:w-10 md:h-10" /></div>
            <div className="text-center">
              <h2 className="text-2xl md:text-3xl font-black text-slate-800 dark:text-white mb-2">تهيئة الدردشة</h2>
              <p className="text-sm text-slate-500 dark:text-brand-muted">أدخل كلمة مرور لتكون معرفاً للجلسة</p>
            </div>
            
            <form onSubmit={handleStart} className="w-full max-w-sm md:max-w-xl lg:max-w-2xl space-y-6">
              <input 
                ref={inputRef}
                type="text" value={passwordInput} onChange={e => { setPasswordInput(e.target.value); setError(null); }}
                placeholder="كلمة المرور (6 أحرف+)"
                className={`w-full bg-white dark:bg-brand-surface border-2 ${error ? 'border-rose-500' : 'border-slate-200 dark:border-slate-800'} rounded-2xl px-6 py-4 md:py-5 text-center text-xl md:text-2xl font-bold outline-none text-brand-accent shadow-sm`}
                autoFocus
              />
              {error && <p className="text-rose-500 text-xs text-center font-bold animate-fade-in">{error}</p>}
              <Button type="submit" fullWidth disabled={loading} className="py-5 md:py-6 text-lg md:text-xl font-bold" icon={loading ? <Loader2 className="animate-spin" /> : (retryMode ? <RefreshCw /> : <Play />)}>
                {getMainButtonText()}
              </Button>
            </form>
          </div>
        ) : (
          <div className="flex flex-col items-center space-y-8 animate-fade-in relative w-full">
            {/* Local Video Preview */}
            {localStream && (
                <div className="absolute top-0 right-0 w-24 h-32 md:w-32 md:h-44 rounded-2xl overflow-hidden border-2 border-emerald-500/20 shadow-xl z-10 bg-slate-800 animate-fade-in">
                    <video ref={localVideoRef} autoPlay playsInline muted className="w-full h-full object-cover scale-x-[-1]" />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/40 to-transparent pointer-events-none" />
                    <span className="absolute bottom-1 left-1 text-[8px] font-bold text-white/80">معاينة</span>
                </div>
            )}

            <div className="text-center pt-4">
              <div className="w-16 h-16 bg-emerald-500/10 rounded-full flex items-center justify-center mx-auto mb-4 animate-pulse text-emerald-500"><Search size={32} /></div>
              <h2 className="text-2xl md:text-3xl font-black text-slate-800 dark:text-white">بانتظار الطرف الآخر</h2>
            </div>
            <div className="w-full max-w-sm md:max-w-xl lg:max-w-2xl bg-white dark:bg-brand-surface p-8 md:p-12 rounded-[2.5rem] border-2 border-brand-accent/20 shadow-2xl text-center relative overflow-hidden">
              <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-emerald-500 to-transparent animate-shimmer" />
              
              <p className="text-[10px] md:text-xs font-bold text-slate-400 mb-6 uppercase tracking-widest">شارك الجلسة للبدء</p>
              
              <div className="flex flex-col items-center gap-6">
                <div 
                  onClick={() => setShowShareModal(true)}
                  className="bg-white p-4 rounded-3xl shadow-xl border-4 border-emerald-500/20 cursor-pointer hover:scale-105 transition-transform"
                >
                  <QRCodeCanvas 
                    value={encryptSessionData(JSON.stringify({ type: 'online-join', password: sessionPassword }))} 
                    size={160}
                    level="H"
                    includeMargin={true}
                    className="md:w-56 md:h-56"
                  />
                </div>
                
                <div className="space-y-1">
                  <p className="text-lg md:text-xl font-black text-slate-800 dark:text-white">امسح الباركود للبدء</p>
                  <p className="text-xs text-slate-400">أو اضغط على الباركود لخيارات المشاركة</p>
                </div>
              </div>
            </div>

            <div className="w-full max-w-sm md:max-w-xl lg:max-w-2xl bg-emerald-500/5 dark:bg-emerald-500/10 rounded-[2rem] p-6 border-2 border-emerald-500/10 space-y-4">
              <h3 className="text-sm md:text-base font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-2"><BellRing size={16} />{TEXTS.HOST.PAGER_SECTION_TITLE}</h3>
              <input 
                type="text" 
                value={pagerCode} 
                onChange={e => { 
                  // Allow alphanumeric, underscore, hyphen, and Arabic characters.
                  const val = e.target.value.replace(/[^a-zA-Z0-9_\-\u0600-\u06FF\s]/g, '');
                  setPagerCode(val); 
                  setPagerError(null); 
                  setPagerStatus('idle'); 
                }}
                placeholder={TEXTS.HOST.PAGER_INPUT_PLACEHOLDER}
                className="w-full bg-white dark:bg-brand-surface border-2 border-slate-200 dark:border-slate-700 rounded-xl px-4 py-3 md:py-4 text-center font-bold outline-none focus:border-emerald-500 ltr text-base md:text-lg"
                maxLength={20}
              />
              <Button 
                onClick={handleRingAction} 
                disabled={!pagerCode.trim() || (pagerStatus !== 'idle' && pagerStatus !== 'failed' && pagerStatus !== 'busy' && pagerStatus !== 'ringing' && pagerStatus !== 'sending' && pagerStatus !== 'delivered')} 
                fullWidth 
                className={`py-4 md:py-5 text-base md:text-lg ${getPagerButtonClass()}`}
              >
                {getPagerButtonContent()}
              </Button>
              {(pagerError || pagerStatus === 'delivered') && (
                  <p className={`text-[10px] md:text-xs font-bold text-center animate-fade-in flex justify-center items-center gap-1 ${pagerStatus === 'delivered' ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-500 dark:text-slate-400'}`}>
                      {pagerStatus === 'delivered' ? <CheckCircle2 size={10} /> : <AlertCircle size={10} />} 
                      {pagerStatus === 'delivered' ? TEXTS.HOST.PAGER_DELIVERED : pagerError}
                  </p>
              )}
            </div>
          </div>
        )}
      </div>

      {isReady && (
        <div className="p-6 bg-white dark:bg-brand-surface border-t border-slate-200 dark:border-slate-800">
          <div className="max-w-sm mx-auto w-full">
            <div className="flex justify-between items-center mb-6 px-2">
              <div className="flex items-center gap-2 text-slate-400 text-[10px] font-bold uppercase tracking-widest">
                <Clock size={12} /><span>تنتهي خلال {Math.floor(timeLeft/60)}:{(timeLeft%60).toString().padStart(2, '0')}</span>
              </div>
              <div className="flex items-center gap-2 text-emerald-500 text-[10px] font-bold"><div className="w-2 h-2 bg-emerald-500 rounded-full animate-ping"></div><span>نشط</span></div>
            </div>
            <Button onClick={() => onCancel(true)} variant="danger" fullWidth icon={<X />}>إلغاء الجلسة</Button>
          </div>
        </div>
      )}

      {/* Share Modal */}
      {showShareModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-6 bg-black/80 animate-fade-in">
          <div className="bg-white dark:bg-brand-surface w-full max-w-sm rounded-[2.5rem] p-8 text-center shadow-2xl relative animate-scale-in">
            <button 
              onClick={() => setShowShareModal(false)}
              className="absolute top-6 right-6 p-2 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500"
            >
              <X size={20} />
            </button>

            <h3 className="text-xl font-black text-slate-800 dark:text-white mb-6">مشاركة الجلسة</h3>
            
            <div className="flex justify-center mb-8">
              <div ref={qrContainerRef} className="bg-white p-6 rounded-3xl shadow-xl border-4 border-emerald-500/20">
                  <QRCodeCanvas 
                    value={encryptSessionData(JSON.stringify({ type: 'online-join', password: sessionPassword }))} 
                    size={200}
                    level="H"
                    includeMargin={true}
                  />
              </div>
            </div>

            <div className="mb-8">
              <p className="text-xs text-slate-400 mb-2 uppercase tracking-widest font-bold">جاهز للجلسة</p>
              <div className="text-sm font-medium text-slate-500 italic">الرمز مخفي للأمان</div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <button 
                onClick={handleShare}
                className="flex flex-col items-center gap-2 p-4 rounded-2xl bg-emerald-500 text-white font-bold shadow-lg shadow-emerald-500/20 active:scale-95 transition-all"
              >
                <ExternalLink size={24} />
                <span className="text-xs">مشاركة الرابط</span>
              </button>
              
              <button 
                onClick={handleSaveImage}
                className="flex flex-col items-center gap-2 p-4 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-white font-bold active:scale-95 transition-all"
              >
                <Download size={24} />
                <span className="text-xs">حفظ كصورة</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
});
