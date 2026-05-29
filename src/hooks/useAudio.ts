import { useRef, useCallback, useState, useEffect, useMemo } from 'react';
import { RINGTONE_TEMPLATES } from '../constants';
import { RingtoneTemplate } from '../types';
import { settingsService } from '../services/SettingsService';

export const useAudio = () => {
  const audioContextRef = useRef<AudioContext | null>(null);
  const customAudioSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const ringbackIntervalRef = useRef<number | null>(null);
  const alarmIntervalRef = useRef<number | null>(null);
  const isAlarmPlayingRef = useRef(false);
  const [activeRingtone, setActiveRingtone] = useState<RingtoneTemplate>(RINGTONE_TEMPLATES[0]);

  // Load saved ringtone
  useEffect(() => {
    const savedToneId = settingsService.get('ringtoneTemplate');
    if (savedToneId) {
        const t = RINGTONE_TEMPLATES.find(x => x.id === savedToneId);
        if (t) setActiveRingtone(t);
    }
    
    const handleSettingsChange = (e: Event) => {
        const customEvent = e as CustomEvent;
        if (customEvent.detail && customEvent.detail.key === 'ringtoneTemplate') {
            const t = RINGTONE_TEMPLATES.find(x => x.id === customEvent.detail.value);
            if (t) setActiveRingtone(t);
        }
    };
    window.addEventListener('app-settings-changed', handleSettingsChange);
    return () => window.removeEventListener('app-settings-changed', handleSettingsChange);
  }, []);

  const forceUnlockAudio = useCallback(async () => {
    try {
      if (!audioContextRef.current) {
        const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
        audioContextRef.current = new AudioCtx();
      }
      if (audioContextRef.current.state === 'suspended') {
        await audioContextRef.current.resume();
      }
    } catch (e) { console.warn("Audio unlock failed", e); }
  }, []);

  const playSoundEffect = useCallback((type: 'msg' | 'sent' | 'delete') => {
      if (!settingsService.get('msgSound') && type !== 'delete') return;
      forceUnlockAudio().then(() => {
          try {
              const ctx = audioContextRef.current!;
              const t = ctx.currentTime;
              const osc = ctx.createOscillator();
              const gain = ctx.createGain();
              
              if (type === 'delete') {
                  // A "poof" or "erase" sound
                  // Noise-like burst
                  const bufferSize = ctx.sampleRate * 0.2;
                  const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
                  const data = buffer.getChannelData(0);
                  for (let i = 0; i < bufferSize; i++) {
                      data[i] = Math.random() * 2 - 1;
                  }
                  
                  const noise = ctx.createBufferSource();
                  noise.buffer = buffer;
                  
                  const filter = ctx.createBiquadFilter();
                  filter.type = 'lowpass';
                  filter.frequency.setValueAtTime(1000, t);
                  filter.frequency.exponentialRampToValueAtTime(100, t + 0.2);
                  
                  const noiseGain = ctx.createGain();
                  noiseGain.gain.setValueAtTime(0.2, t);
                  noiseGain.gain.exponentialRampToValueAtTime(0.01, t + 0.2);
                  
                  noise.connect(filter);
                  filter.connect(noiseGain);
                  noiseGain.connect(ctx.destination);
                  
                  noise.start(t);
                  noise.stop(t + 0.2);

                  // Add a low thump
                  const osc2 = ctx.createOscillator();
                  const gain2 = ctx.createGain();
                  osc2.type = 'sine';
                  osc2.frequency.setValueAtTime(100, t);
                  osc2.frequency.exponentialRampToValueAtTime(40, t + 0.1);
                  gain2.gain.setValueAtTime(0.1, t);
                  gain2.gain.exponentialRampToValueAtTime(0.01, t + 0.1);
                  osc2.connect(gain2); gain2.connect(ctx.destination);
                  osc2.start(t); osc2.stop(t + 0.1);
              } else {
                  osc.type = 'sine';
                  osc.frequency.setValueAtTime(type === 'msg' ? 800 : 400, t);
                  osc.frequency.exponentialRampToValueAtTime(type === 'msg' ? 400 : 900, t + 0.1);
                  gain.gain.setValueAtTime(0.05, t);
                  gain.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
                  osc.connect(gain); gain.connect(ctx.destination);
                  osc.start(t); osc.stop(t + 0.1);
              }
          } catch(e) {}
      });
  }, [forceUnlockAudio]);

  const startRingbackTone = useCallback(async () => {
    if (ringbackIntervalRef.current) return; // Already running
    await forceUnlockAudio();
    
    const playRing = () => {
        try {
            const ctx = audioContextRef.current!;
            if (!ctx) return;
            const t = ctx.currentTime;
            const osc1 = ctx.createOscillator();
            const osc2 = ctx.createOscillator();
            const gain = ctx.createGain();
            osc1.type = 'sine'; osc1.frequency.setValueAtTime(440, t); 
            osc2.type = 'sine'; osc2.frequency.setValueAtTime(480, t);
            osc1.connect(gain); osc2.connect(gain); gain.connect(ctx.destination);
            gain.gain.setValueAtTime(0, t);
            gain.gain.linearRampToValueAtTime(0.1, t + 0.1);
            gain.gain.linearRampToValueAtTime(0.1, t + 1.2);
            gain.gain.linearRampToValueAtTime(0, t + 1.3);
            osc1.start(t); osc2.start(t); osc1.stop(t + 1.5); osc2.stop(t + 1.5);
        } catch(e){}
    };
    playRing();
    ringbackIntervalRef.current = window.setInterval(playRing, 3500); 
  }, [forceUnlockAudio]);

  const stopRingbackTone = useCallback(() => {
      if (ringbackIntervalRef.current) { clearInterval(ringbackIntervalRef.current); ringbackIntervalRef.current = null; }
  }, []);

  const startAlarm = useCallback(async () => {
      if (isAlarmPlayingRef.current) return; // Already running or starting
      isAlarmPlayingRef.current = true;
      
      await forceUnlockAudio();
      
      // Re-check if it was stopped while unlocking
      if (!isAlarmPlayingRef.current) return;
      
      if (alarmIntervalRef.current || customAudioSourceRef.current) return;
      
      const playTone = async () => {
          // Re-check if still should be playing
          if (!isAlarmPlayingRef.current) return;
          
          const ctx = audioContextRef.current;
          if (!ctx) return;
          
          if (activeRingtone.soundConfig.waveType === 'custom') {
              const customData = settingsService.get('customRingtoneData');
              if (customData) {
                  try {
                      const response = await fetch(customData);
                      const buf = await response.arrayBuffer();
                      const audioBuf = await ctx.decodeAudioData(buf);
                      
                      // Re-check if cancelled
                      if (alarmIntervalRef.current === null && customAudioSourceRef.current === null) {
                          const source = ctx.createBufferSource();
                          source.buffer = audioBuf;
                          source.connect(ctx.destination);
                          source.loop = true;
                          source.start();
                          customAudioSourceRef.current = source;
                      }
                  } catch(e) { console.error(e); }
              }
          } else {
              const runOsc = () => {
                  try {
                      const t = ctx.currentTime;
                      const osc = ctx.createOscillator();
                      const gain = ctx.createGain();
                      osc.type = activeRingtone.soundConfig.waveType as OscillatorType;
                      osc.frequency.setValueAtTime(activeRingtone.soundConfig.baseFreq, t);
                      if (activeRingtone.soundConfig.ramp === 'exponential') osc.frequency.exponentialRampToValueAtTime(activeRingtone.soundConfig.targetFreq, t + activeRingtone.soundConfig.duration);
                      else if (activeRingtone.soundConfig.ramp === 'linear') osc.frequency.linearRampToValueAtTime(activeRingtone.soundConfig.targetFreq, t + activeRingtone.soundConfig.duration);
                      
                      gain.gain.setValueAtTime(0, t);
                      gain.gain.linearRampToValueAtTime(0.5, t + 0.05);
                      gain.gain.linearRampToValueAtTime(0, t + activeRingtone.soundConfig.duration);
                      
                      osc.connect(gain);
                      gain.connect(ctx.destination);
                      osc.start(t);
                      osc.stop(t + activeRingtone.soundConfig.duration + 0.1);
                  } catch(e) {}
              };
              
              // Only start if not cancelled
              if (alarmIntervalRef.current === null) {
                  runOsc();
                  alarmIntervalRef.current = window.setInterval(runOsc, activeRingtone.soundConfig.interval);
              }
          }
      };
      playTone();
      if ('Notification' in window || (window as any).Capacitor?.isNativePlatform()) {

      }
  }, [activeRingtone, forceUnlockAudio]);

  const stopAlarm = useCallback(() => {
      isAlarmPlayingRef.current = false;
      if (alarmIntervalRef.current) { clearInterval(alarmIntervalRef.current); alarmIntervalRef.current = null; }
      if (customAudioSourceRef.current) { try { customAudioSourceRef.current.stop(); } catch(e){} customAudioSourceRef.current = null; }
  }, []);

  const playPrompt = useCallback((type: 'invalid' | 'offline' | 'busy') => {
      const messages = {
          'invalid': 'عذراً، الرمز الذي أدخلته غير صحيح.',
          'offline': 'عذراً، المشترك الذي تحاول الاتصال به خارج نطاق التغطية حالياً.',
          'busy': 'المشترك مشغول بمكالمة أخرى في الوقت الحالي.'
      };

      try {
          const audio = new window.Audio(`/audio/${type}.wav`);
          audio.play().catch(e => {
              console.warn('Failed to play audio file, falling back to TTS', e);
              const utterance = new SpeechSynthesisUtterance(messages[type]);
              utterance.lang = 'ar-SA';
              window.speechSynthesis.speak(utterance);
          });
      } catch (e) {
          console.error('Audio play error', e);
          const utterance = new SpeechSynthesisUtterance(messages[type]);
          utterance.lang = 'ar-SA';
          window.speechSynthesis.speak(utterance);
      }
  }, []);

  const lastRejectionTimeRef = useRef<number>(0);
  const playRejectionTone = useCallback(async () => {
      const now = Date.now();
      if (now - lastRejectionTimeRef.current < 2000) return; // Throttle 2s
      lastRejectionTimeRef.current = now;
      
      await forceUnlockAudio();
      try {
          const ctx = audioContextRef.current!;
          const t = ctx.currentTime;
          
          // Standard "toot toot toot" (Busy tone)
          // 425Hz, 200ms on, 200ms off, repeated 4 times
          const playToot = (startTime: number) => {
              const osc = ctx.createOscillator();
              const gain = ctx.createGain();
              
              osc.type = 'sine';
              osc.frequency.setValueAtTime(425, startTime);
              
              gain.gain.setValueAtTime(0, startTime);
              gain.gain.linearRampToValueAtTime(0.3, startTime + 0.01);
              gain.gain.setValueAtTime(0.3, startTime + 0.19);
              gain.gain.linearRampToValueAtTime(0, startTime + 0.2);
              
              osc.connect(gain);
              gain.connect(ctx.destination);
              
              osc.start(startTime);
              osc.stop(startTime + 0.2);
          };

          // Play 4 times with 200ms gap
          for (let i = 0; i < 4; i++) {
              playToot(t + i * 0.4);
          }
      } catch(e) {}
  }, [forceUnlockAudio]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      console.log("AUDIO: Hook unmounting, clearing intervals and stopping sources...");
      if (ringbackIntervalRef.current) clearInterval(ringbackIntervalRef.current);
      if (alarmIntervalRef.current) clearInterval(alarmIntervalRef.current);
      if (customAudioSourceRef.current) {
          try { customAudioSourceRef.current.stop(); } catch(e) {}
      }
    };
  }, []);

  return useMemo(() => ({
    forceUnlockAudio,
    playSoundEffect,
    startRingbackTone,
    stopRingbackTone,
    startAlarm,
    stopAlarm,
    playPrompt,
    playRejectionTone
  }), [
    forceUnlockAudio,
    playSoundEffect,
    startRingbackTone,
    stopRingbackTone,
    startAlarm,
    stopAlarm,
    playPrompt,
    playRejectionTone
  ]);
};
