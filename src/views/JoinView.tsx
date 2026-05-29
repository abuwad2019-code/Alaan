import React, { useState } from 'react';
import { TEXTS } from '../constants';
import { Button } from '../components/Button';
import { QRScanner } from '../components/QRScanner';
import { decryptSessionData } from '../utils/crypto';
import { ArrowLeft, KeyRound, Loader2, Play, AlertCircle, XCircle, Scan, X } from 'lucide-react';
import { AppSessionState } from '../types';

interface JoinViewProps {
  onConnect: (password: string, onError: (msg: string) => void) => Promise<void>;
  onBack: () => void;
  onCancel: () => void;
  appState: AppSessionState;
  externalError?: string | null;
  initialPassword?: string;
}

export const JoinView: React.FC<JoinViewProps> = React.memo(({ onConnect, onBack, onCancel, appState, externalError, initialPassword }) => {
  const [password, setPassword] = useState(initialPassword || '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showScanner, setShowScanner] = useState(false);
  const inputRef = React.useRef<HTMLInputElement>(null);

  const isWaitingApproval = loading || ((appState === 'waiting_for_host' || appState === 'connecting_p2p') && !error);

  // Auto-focus input on mount
  React.useEffect(() => {
    if (!showScanner && !isWaitingApproval) {
        setTimeout(() => inputRef.current?.focus(), 300);
    }
  }, [showScanner, isWaitingApproval]);

  // Sync password with initialPassword prop
  React.useEffect(() => {
    if (initialPassword !== undefined && initialPassword !== null && initialPassword !== '') {
      setPassword(initialPassword);
    }
  }, [initialPassword]); // Only sync when the prop changes

  // Sync external error to local error
  React.useEffect(() => {
      if (externalError) {
          setError(externalError);
          setLoading(false);
      }
  }, [externalError]);

  const handleCancel = () => {
      setLoading(false);
      setError(null);
      setPassword('');
      onCancel();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    if (password.trim().length > 0) {
        try {
            await onConnect(password, (errorMessage) => {
                console.log("JoinView received error:", errorMessage);
                setError(errorMessage);
            });
            setLoading(false);
        } catch (e) {
            setLoading(false);
        }
    } else {
        setLoading(false);
    }
  };

  const handleScan = async (data: string) => {
      if (!data) return;
      
      try {
          // Try to decrypt first
          const decrypted = decryptSessionData(data);
          const payload = decrypted || data; // Fallback to raw data if decryption fails (for legacy support)

          let parsed;
          try {
              parsed = JSON.parse(payload);
          } catch (e) {
              // Not JSON, use as plain text
              setPassword(payload);
              setShowScanner(false);
              return;
          }

          if (parsed.type === 'online-join' && parsed.password) {
              setPassword(parsed.password);
              setShowScanner(false);
              // Auto-submit
              setLoading(true);
              
              // Give the camera hardware a moment to fully release before requesting it again
              setTimeout(async () => {
                  try {
                      await onConnect(parsed.password, (errorMessage) => {
                          setLoading(false);
                          setError(errorMessage);
                      });
                      setLoading(false);
                  } catch (e) {
                      setLoading(false);
                  }
              }, 1000);
          } else {
             // Try as plain text
             setPassword(payload);
             setShowScanner(false);
          }
      } catch (e) {
          // Plain text fallback
          setPassword(data);
          setShowScanner(false);
      }
  };

  const getIcon = () => {
    if (isWaitingApproval && !error) return <Loader2 className="w-10 h-10 animate-spin" />;
    if (error) return <XCircle className="w-10 h-10" />;
    return <KeyRound className="w-10 h-10" />;
  };

  const getTitle = () => {
    if (loading) return 'جاري تهيئة الجلسة...';
    if (appState === 'waiting_for_host') return 'بانتظار موافقة المضيف...';
    if (appState === 'connecting_p2p') return 'جاري تأمين الجلسة...';
    if (isWaitingApproval && !error) return 'جاري طلب الجلسة...';
    if (error) return 'فشل الطلب';
    return TEXTS.JOIN.TITLE;
  };

  const getStatusText = (state: AppSessionState) => {
      switch (state) {
          case 'waiting_for_host': return 'بانتظار موافقة المضيف...';
          case 'connecting_p2p': return 'جاري تأمين الجلسة...';
          case 'active': return 'تم بدء الجلسة!';
          default: return 'جاري المعالجة...';
      }
  };

  if (showScanner) {
      return (
          <div className="flex flex-col h-full bg-black relative">
              <QRScanner 
                  onScan={handleScan} 
                  onClose={() => setShowScanner(false)}
                  subtitle="وجه الكاميرا نحو رمز الجلسة"
              />
              <button 
                  onClick={() => setShowScanner(false)}
                  className="absolute top-6 left-6 p-3 bg-black/50 rounded-full text-white z-50"
              >
                  <X />
              </button>
          </div>
      );
  }

  return (
    <div className="flex flex-col h-full animate-fade-in bg-brand-light dark:bg-brand-dark transition-colors duration-300" style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}>
      <div className="w-full px-6 pb-2">
        <div className="max-w-sm md:max-w-xl lg:max-w-2xl mx-auto w-full flex items-center pt-6">
          <button onClick={onBack} className="p-2 rounded-full hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-500 dark:text-brand-muted transition-colors">
              <ArrowLeft />
          </button>
        </div>
      </div>
      <div className="flex-1 flex flex-col justify-center items-center space-y-6 px-6 w-full">
        <div className={`w-20 h-20 md:w-28 md:h-28 rounded-3xl ${error ? 'bg-rose-500/10 text-rose-500' : 'bg-brand-lightSurface dark:bg-brand-surface text-brand-accent'} flex items-center justify-center mb-2 shadow-inner transition-colors shrink-0`}>
            {getIcon()}
        </div>
        <h2 className="text-2xl md:text-4xl font-black text-center text-slate-800 dark:text-white">
            {getTitle()}
        </h2>
        {isWaitingApproval && !error ? (
            <div className="text-center animate-pulse text-emerald-600 dark:text-brand-accent font-bold px-8 text-base md:text-xl">
                {getStatusText(appState)}
            </div>
        ) : (
            <div className="w-full max-w-sm md:max-w-xl lg:max-w-2xl space-y-4">
                <form onSubmit={handleSubmit} className="w-full space-y-4">
                    <div className="relative">
                        <input 
                            ref={inputRef}
                            type="text" 
                            value={password} 
                            onChange={(e) => { setPassword(e.target.value); setError(null); }} 
                            placeholder={TEXTS.JOIN.INPUT_PLACEHOLDER} 
                            className={`w-full bg-white dark:bg-brand-surface border-2 ${error ? 'border-rose-500' : 'border-slate-300 dark:border-slate-700 focus:border-brand-accent'} rounded-2xl px-6 py-5 md:py-6 pr-14 text-center text-xl md:text-2xl font-bold outline-none transition-all placeholder:text-slate-400 dark:placeholder:text-slate-600 placeholder:text-base md:placeholder:text-lg placeholder:font-normal text-slate-800 dark:text-white shadow-sm`} 
                            autoFocus 
                            disabled={loading}
                        />
                        <button 
                            type="button"
                            onClick={() => setShowScanner(true)}
                            className="absolute left-4 top-1/2 -translate-y-1/2 p-2 text-slate-400 hover:text-brand-accent transition-colors"
                        >
                            <Scan size={20} className="md:w-6 md:h-6" />
                        </button>
                    </div>
                    {error && (
                        <div className="flex items-center justify-center gap-2 text-rose-500 text-sm md:text-base font-bold animate-fade-in text-center px-4">
                            <AlertCircle size={16} className="shrink-0" />
                            <span>{error}</span>
                        </div>
                    )}
                </form>
            </div>
        )}
      </div>
      <div className="mb-8 px-6 w-full max-w-sm md:max-w-xl lg:max-w-2xl mx-auto">
        {isWaitingApproval && !error ? (
            <Button onClick={handleCancel} variant="danger" fullWidth className="py-5 md:py-6 text-lg md:text-xl font-black">{TEXTS.JOIN.CANCEL}</Button>
        ) : (
            <Button onClick={(e) => handleSubmit(e as any)} disabled={!password.trim() || loading} fullWidth icon={loading ? <Loader2 className="animate-spin" /> : <Play />} className={`py-5 md:py-6 text-lg md:text-xl font-black ${error ? "bg-slate-400 hover:bg-slate-500 dark:bg-slate-700" : ""}`}>
                {loading ? 'جاري التحقق...' : (error ? 'المحاولة مرة أخرى' : TEXTS.JOIN.CONNECT_BTN)}
            </Button>
        )}
      </div>
    </div>
  );
});
