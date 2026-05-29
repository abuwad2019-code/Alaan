import React, { useState, useEffect, useRef } from 'react';
import { Button } from '../components/Button';
import { APP_NAME, APP_TAGLINE } from '../constants';
import { Zap, Camera, Mic, Bell, ChevronLeft, ShieldCheck, Smartphone, CheckCircle2, AlertTriangle, FolderOpen } from 'lucide-react';
import { Filesystem } from '@capacitor/filesystem';
import { Capacitor } from '@capacitor/core';

import { motion, AnimatePresence } from 'framer-motion';

interface OnboardingViewProps {
  onFinish: () => void;
}

export const OnboardingView: React.FC<OnboardingViewProps> = ({ onFinish }) => {
  const [currentSlide, setCurrentSlide] = useState(0);
  const [permissionsGranted, setPermissionsGranted] = useState(false);
  const [permissionsSkipped, setPermissionsSkipped] = useState(false);
  const [isRequesting, setIsRequesting] = useState(false);
  const totalSlides = 3;
  const slideInterval = useRef<number | null>(null);

  // Auto-advance logic
  useEffect(() => {
    startAutoPlay();
    return () => stopAutoPlay();
  }, [currentSlide]);

  const startAutoPlay = () => {
    stopAutoPlay();
    // Don't auto-advance if we are on the permissions slide (index 1) and haven't granted yet, 
    // or if we are on the last slide (index 2)
    if ((currentSlide === 1 && !permissionsGranted && !permissionsSkipped) || currentSlide === 2) return;

    slideInterval.current = window.setInterval(() => {
      setCurrentSlide((prev) => (prev + 1) % totalSlides);
    }, 5000);
  };

  const stopAutoPlay = () => {
    if (slideInterval.current) {
      clearInterval(slideInterval.current);
      slideInterval.current = null;
    }
  };

  const handleSkipPermissions = () => {
      stopAutoPlay();
      setPermissionsSkipped(true);
      setPermissionsGranted(false);
      setCurrentSlide(2);
  };

  const handleGrantPermissions = async () => {
    setIsRequesting(true);
    stopAutoPlay();

    const withTimeout = (promise: Promise<MediaStream>, ms: number) => {
      let timeoutId: any;
      const timeoutPromise = new Promise<never>((_, reject) => {
        timeoutId = setTimeout(() => {
          reject(new Error('TIMEOUT_MEDIA_START'));
        }, ms);
      });
      return Promise.race([promise, timeoutPromise]).finally(() => {
        clearTimeout(timeoutId);
      });
    };

    try {
      // 2. Request Camera & Mic (Browser API - works in WebView)
      let stream: MediaStream | null = null;
      try {
        console.log("ONBOARDING: Requesting combined permissions...");
        stream = await withTimeout(navigator.mediaDevices.getUserMedia({ video: true, audio: true }), 15000);
      } catch (err: any) {
        console.warn("ONBOARDING: Combined permission request failed or timed out, trying individually...", err);
        try {
          // Try audio only
          console.log("ONBOARDING: Requesting audio only...");
          const audioStream = await withTimeout(navigator.mediaDevices.getUserMedia({ audio: true }), 10000);
          audioStream.getTracks().forEach(track => track.stop());
          
          // Try video only
          console.log("ONBOARDING: Requesting video only...");
          const videoStream = await withTimeout(navigator.mediaDevices.getUserMedia({ video: true }), 10000);
          videoStream.getTracks().forEach(track => track.stop());
          
          setPermissionsGranted(true);
        } catch (individualErr: any) {
          console.error("ONBOARDING: Individual permission request failed:", individualErr);
          throw individualErr;
        }
      }

      if (stream) {
        stream.getTracks().forEach(track => track.stop());
      }

      // 3. Request Filesystem (Capacitor)
      if (Capacitor.isNativePlatform()) {
        try {
          await Filesystem.requestPermissions();
        } catch (e) {
          console.warn("Filesystem permissions failed", e);
        }

        // 4. Request Notification permissions (for Android 13+)
        try {
          const { ForegroundService } = await import('@capawesome-team/capacitor-android-foreground-service');
          await ForegroundService.requestPermissions();
        } catch (e) {
          console.warn("Notification permissions failed", e);
        }
      }

      setPermissionsGranted(true);
      setPermissionsSkipped(false);
      
      // Auto advance after success
      setTimeout(() => {
        setCurrentSlide(2);
      }, 500);

    } catch (e) {
      console.error("Permission error:", e);
      // Even if failed, mark as done so user isn't stuck, but maybe show a toast in a real app
      // For now, we allow them to proceed.
      setPermissionsGranted(true);
      setPermissionsSkipped(false);
      setCurrentSlide(2);
    } finally {
      setIsRequesting(false);
    }
  };

  const slides = [
    // SLIDE 1: Welcome
    {
      id: 'welcome',
      content: (
        <div className="flex flex-col items-center justify-center h-full px-6 text-center space-y-8 animate-fade-in">
          <div className="relative group">
            <div className="absolute inset-0 bg-emerald-500/10 rounded-full animate-pulse-slow" />
            <svg className="w-48 h-48 relative z-10 drop-shadow-xl" viewBox="0 0 512 512" fill="none">
               <defs>
                  <linearGradient id="onboardGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor="#34d399" />
                      <stop offset="100%" stopColor="#059669" />
                  </linearGradient>
              </defs>
              <path d="M 280 40 L 90 290 H 260 L 230 472 L 420 220 H 250 L 280 40 Z" 
                    stroke="url(#onboardGrad)" strokeWidth="15" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
          
          <div className="space-y-2">
            <h1 className="text-5xl font-black text-transparent bg-clip-text bg-gradient-to-r from-emerald-400 to-emerald-200">
              {APP_NAME}
            </h1>
            <p className="text-xl text-slate-300 font-medium leading-relaxed">
              {APP_TAGLINE}
            </p>
          </div>
          
          <div className="flex items-center gap-4 text-xs font-bold text-slate-500 uppercase tracking-widest bg-slate-800/50 px-4 py-2 rounded-full border border-slate-700">
             <span>مشفر</span> • <span>آمن</span> • <span>فوري</span>
          </div>
        </div>
      )
    },
    
    // SLIDE 2: Permissions
    {
      id: 'permissions',
      content: (
        <div className="flex flex-col items-center justify-center h-full px-6 text-center space-y-10 animate-fade-in">
           <div className="space-y-4">
              <div className="w-16 h-16 bg-slate-800 rounded-2xl flex items-center justify-center mx-auto text-emerald-500 border border-emerald-500/20 shadow-lg shadow-emerald-500/10">
                 <ShieldCheck size={32} />
              </div>
              <h2 className="text-3xl font-bold text-white">إعداد التجربة</h2>
              <p className="text-slate-400 text-sm max-w-xs mx-auto">
                لكي يعمل {APP_NAME} بكفاءة، نحتاج إلى بعض الصلاحيات الأساسية. نحن لا نقوم بتخزين أي بيانات.
              </p>
           </div>

           <div className="grid grid-cols-2 gap-4 w-full max-w-sm">
              <div className="flex flex-col items-center gap-3 p-4 bg-slate-800/50 rounded-2xl border border-slate-700">
                 <Camera className="text-emerald-400" size={24} />
                 <span className="text-[10px] text-slate-300">الكاميرا</span>
              </div>
              <div className="flex flex-col items-center gap-3 p-4 bg-slate-800/50 rounded-2xl border border-slate-700">
                 <Mic className="text-emerald-400" size={24} />
                 <span className="text-[10px] text-slate-300">الصوت</span>
              </div>
              <div className="flex flex-col items-center gap-3 p-4 bg-slate-800/50 rounded-2xl border border-slate-700">
                 <Bell className="text-emerald-400" size={24} />
                 <span className="text-[10px] text-slate-300">التنبيهات</span>
              </div>
              <div className="flex flex-col items-center gap-3 p-4 bg-slate-800/50 rounded-2xl border border-slate-700">
                 <FolderOpen className="text-emerald-400" size={24} />
                 <span className="text-[10px] text-slate-300">الملفات</span>
              </div>
           </div>

           <div className="w-full max-w-sm pt-4 flex flex-col gap-4">
              {!permissionsGranted ? (
                <>
                    <Button 
                        onClick={handleGrantPermissions} 
                        fullWidth 
                        className="bg-emerald-500 hover:bg-emerald-400 text-brand-dark py-4 text-lg"
                        disabled={isRequesting}
                    >
                        {isRequesting ? 'جاري الطلب...' : 'منح الصلاحيات'}
                    </Button>
                    <button 
                        onClick={handleSkipPermissions}
                        className="text-slate-500 text-sm font-bold hover:text-white transition-colors py-2"
                        disabled={isRequesting}
                    >
                        تخطي الآن
                    </button>
                </>
              ) : (
                <div className="flex items-center justify-center gap-2 text-emerald-400 font-bold bg-emerald-500/10 py-3 rounded-xl border border-emerald-500/20">
                    <CheckCircle2 size={20} />
                    <span>تم منح الصلاحيات بنجاح</span>
                </div>
              )}
           </div>
        </div>
      )
    },

    // SLIDE 3: Ready
    {
      id: 'ready',
      content: (
        <div className="flex flex-col items-center justify-center h-full px-6 text-center space-y-8 animate-fade-in">
           <div className="relative">
              {permissionsSkipped ? (
                  <>
                     <div className="absolute inset-0 bg-amber-500/10 rounded-full" />
                     <AlertTriangle size={100} className="text-amber-500 relative z-10 drop-shadow-xl" strokeWidth={1} />
                  </>
              ) : (
                  <>
                     <div className="absolute inset-0 bg-blue-500/10 rounded-full" />
                     <Smartphone size={100} className="text-white relative z-10 drop-shadow-xl" strokeWidth={1} />
                     <div className="absolute top-0 right-0 p-2 bg-emerald-500 rounded-full z-20 animate-bounce">
                        <Zap size={20} className="text-brand-dark" fill="currentColor" />
                     </div>
                  </>
              )}
           </div>

           <div className="space-y-4">
              <h2 className="text-4xl font-black text-white">
                  {permissionsSkipped ? 'تنبيه هام' : 'أنت جاهز للانطلاق'}
              </h2>
              <p className="text-lg text-slate-300">
                {permissionsSkipped ? (
                    <span className="text-amber-400 font-bold">
                        لقد تخطيت منح الصلاحيات. لن تتمكن من إجراء المكالمات أو تلقي التنبيهات حتى تقوم بتفعيلها من الإعدادات.
                    </span>
                ) : (
                    <>
                        تجربة تواصل فريدة، آمنة، ومباشرة تنتظرك.
                        <br />
                        <span className="text-emerald-400 font-bold">عش اللحظة الآن.</span>
                    </>
                )}
              </p>
           </div>

           <div className="w-full max-w-xs pt-8">
              <Button 
                onClick={onFinish} 
                fullWidth 
                className={`text-brand-dark py-4 text-xl font-black shadow-[0_0_20px_rgba(255,255,255,0.3)] ${permissionsSkipped ? 'bg-amber-500 hover:bg-amber-400' : 'bg-white hover:bg-slate-200'}`}
                icon={<ChevronLeft className="mr-2" />}
              >
                {permissionsSkipped ? 'فهمت، ابدأ' : 'ابدأ الآن'}
              </Button>
           </div>
        </div>
      )
    }
  ];

  return (
    <div className="fixed inset-0 z-50 bg-brand-dark flex flex-col overflow-hidden dir-rtl">
      
      {/* Slides Track */}
      <div className="flex-1 relative overflow-hidden">
        <AnimatePresence mode="wait">
          <motion.div
            key={currentSlide}
            initial={{ x: '100%', opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: '-100%', opacity: 0 }}
            transition={{ type: 'spring', stiffness: 300, damping: 30 }}
            className="absolute inset-0 w-full h-full"
          >
            <div className="w-full h-full relative overflow-hidden bg-brand-dark">
               {/* Background decorative elements */}
               <div className="absolute top-0 left-0 w-full h-full opacity-[0.03] pointer-events-none">
                   <div className="absolute top-10 left-10 w-64 h-64 bg-emerald-500 rounded-full" />
                   <div className="absolute bottom-10 right-10 w-64 h-64 bg-blue-500 rounded-full" />
               </div>
               {slides[currentSlide].content}
            </div>
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Bottom Navigation */}
      <div className="flex flex-col items-center justify-center space-y-6 pb-6 pt-2 bg-gradient-to-t from-brand-dark via-brand-dark to-transparent z-10 pb-safe">
         
         {/* Indicators */}
         <div className="flex items-center gap-3">
            {slides.map((_, index) => (
               <button
                  key={index}
                  onClick={() => {
                      stopAutoPlay();
                      // Prevent skipping permissions via dots manually (unless handled by skip btn)
                      if (index > 1 && !permissionsGranted && !permissionsSkipped) return;
                      setCurrentSlide(index);
                  }}
                  className={`transition-all duration-300 rounded-full ${
                      currentSlide === index 
                      ? 'w-8 h-2.5 bg-emerald-500 shadow-[0_0_10px_rgba(16,185,129,0.5)]' 
                      : 'w-2.5 h-2.5 bg-slate-700 hover:bg-slate-600'
                  }`}
               />
            ))}
         </div>
      </div>
    </div>
  );
};