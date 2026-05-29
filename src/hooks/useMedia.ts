import { useState, useRef, useCallback, useEffect, useMemo } from 'react';
import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle } from '@capacitor/haptics';

export const useMedia = () => {
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [isMicOn, setIsMicOn] = useState(false);
  const [isCamOn, setIsCamOn] = useState(false);
  const [isBackCamera, setIsBackCamera] = useState(false);
  const [isSpeakerOn, setIsSpeakerOn] = useState(false); // Default to FALSE for phone-like experience
  const [isMediaLoading, setIsMediaLoading] = useState(false);
  const [isAudioPlaying, setIsAudioPlaying] = useState(false);
  const [permissionError, setPermissionError] = useState<string | null>(null);

  const streamRef = useRef<MediaStream | null>(null);
  const activeTracksRef = useRef<Set<MediaStreamTrack>>(new Set());
  const isMediaOperationPendingRef = useRef(false);
  const wakeLockRef = useRef<any>(null);

  const setMediaLoading = useCallback((loading: boolean) => {
    setIsMediaLoading(loading);
  }, []);

  const requestWakeLock = useCallback(async () => {
    if ('wakeLock' in navigator) {
      try {
        wakeLockRef.current = await (navigator as any).wakeLock.request('screen');
        console.log('Wake Lock is active');
      } catch (err: any) {
        console.error(`${err.name}, ${err.message}`);
      }
    }
  }, []);

  const releaseWakeLock = useCallback(() => {
    if (wakeLockRef.current) {
      wakeLockRef.current.release().then(() => {
        wakeLockRef.current = null;
        console.log('Wake Lock released');
      });
    }
  }, []);

  // Removed visibilitychange listener to keep camera active in background
  useEffect(() => {
    // No-op
  }, []);

  // Smart Device Management (Listen for device changes)
  useEffect(() => {
    const handleDeviceChange = async () => {
      console.log("Media devices changed (plugged/unplugged).");
      if (streamRef.current) {
        const audioTrack = streamRef.current.getAudioTracks()[0];
        const videoTrack = streamRef.current.getVideoTracks()[0];

        const audioEnded = audioTrack && audioTrack.readyState === 'ended';
        const videoEnded = videoTrack && videoTrack.readyState === 'ended';

        if (audioEnded || videoEnded) {
           console.log("Active device disconnected.");
           setPermissionError("تم فصل جهاز الصوت أو الكاميرا. يرجى التحقق من التوصيلات.");
           // Update state to reflect disconnected devices
           if (audioEnded) setIsMicOn(false);
           if (videoEnded) setIsCamOn(false);
        }
      }
    };

    navigator.mediaDevices?.addEventListener('devicechange', handleDeviceChange);

    // Native Headset Detection
    if (Capacitor.isNativePlatform()) {
        const win = window as any;
        
        // Helper to set speakerphone with fallbacks for different plugins
        const setSpeaker = (enabled: boolean) => {
            console.log(`MEDIA: Setting speakerphone to ${enabled}`);
            try {
                // Try our custom updated Proximity plugin first (Android 13 support)
                if (win.cordova && win.cordova.exec) {
                    win.cordova.exec(null, null, "Proximity", "setSpeaker", [enabled]);
                    console.log("MEDIA: Used Proximity.setSpeaker");
                }
                // Try SpeakerPhone plugin
                else if (win.SpeakerPhone && typeof win.SpeakerPhone.setSpeakerphoneOn === 'function') {
                    win.SpeakerPhone.setSpeakerphoneOn(enabled);
                    console.log("MEDIA: Used SpeakerPhone.setSpeakerphoneOn");
                } 
                // Try Speaker plugin (cordova-plugin-speaker)
                else if (win.Speaker && typeof win.Speaker.set === 'function') {
                    win.Speaker.set(enabled);
                    console.log("MEDIA: Used Speaker.set");
                }
                // Try window.plugins.speaker
                else if (win.plugins && win.plugins.speaker && typeof win.plugins.speaker.set === 'function') {
                    win.plugins.speaker.set(enabled);
                    console.log("MEDIA: Used window.plugins.speaker.set");
                }
                else {
                    console.warn("MEDIA: No speaker control plugin found");
                }
            } catch (err) {
                console.error("MEDIA: Error setting speakerphone", err);
            }
        };

        const handleHeadsetChange = (status: any) => {
            console.log("MEDIA: Headset status changed:", status);
            // status can be 'headset_plugged', 'headset_unplugged' or boolean depending on plugin version
            const isPlugged = status === true || status === 'headset_plugged' || (typeof status === 'object' && status.isPlugged);
            
            if (isPlugged) {
                console.log("MEDIA: Headset PLUGGED - disabling speakerphone");
                setSpeaker(false);
                setIsSpeakerOn(false);
            } else {
                console.log("MEDIA: Headset UNPLUGGED - enabling speakerphone if not near ear");
                // We don't want to force speaker if user is holding phone to ear
                // But by default, if no headset, we might want speaker for video calls
                // The proximity hook will handle the ear case
                setSpeaker(true);
                setIsSpeakerOn(true);
            }
        };

        const headsetPlugin = win.HeadsetDetection || (win.plugins && win.plugins.headsetdetection);
        if (headsetPlugin) {
            console.log("MEDIA: HeadsetDetection plugin found");
            headsetPlugin.registerRemoteEvents(handleHeadsetChange);
            // Initial check
            headsetPlugin.detect((isPlugged: boolean) => {
                console.log("MEDIA: Initial headset check:", isPlugged);
                if (isPlugged) handleHeadsetChange(true);
            });
        } else {
            console.warn("MEDIA: HeadsetDetection plugin NOT found");
        }
    }

    return () => {
        navigator.mediaDevices?.removeEventListener('devicechange', handleDeviceChange);
    };
  }, []);

  const stopTrack = useCallback((track: MediaStreamTrack) => {
    try {
      track.stop();
      activeTracksRef.current.delete(track);
    } catch (e) {
      console.error("MEDIA: Failed to stop track", e);
    }
  }, []);

  const stopAllTracks = useCallback(() => {
    console.log("MEDIA: Stopping all tracks", activeTracksRef.current.size);
    activeTracksRef.current.forEach(track => {
      try {
        track.stop();
      } catch (e) {}
    });
    activeTracksRef.current.clear();

    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }
    setStream(null);
    setIsMicOn(false);
    setIsCamOn(false);
    setIsBackCamera(false);
    releaseWakeLock();
  }, [releaseWakeLock]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      console.log("MEDIA: Hook unmounting, stopping all media tracks...");
      stopAllTracks();
    };
  }, [stopAllTracks]);

  const getInitialStream = useCallback(async (
    audio: boolean = true,
    video: boolean = true
  ) => {
    if (isMediaOperationPendingRef.current) return null;
    setPermissionError(null);
    setMediaLoading(true);
    
    // Helper for timeout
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

    const getConstraints = (isFallback = false): MediaStreamConstraints => {
      if (isFallback) {
        return { 
          audio: audio, 
          video: video ? { width: 640, height: 480 } : false 
        };
      }
      return {
        audio: audio ? {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true
        } : false,
        video: video ? {
          width: { ideal: 1280, max: 1920 },
          height: { ideal: 720, max: 1080 },
          frameRate: { ideal: 30, max: 60 },
          facingMode: 'user'
        } : false
      };
    };

    try {
      let mediaStream: MediaStream;
      const initialConstraints = getConstraints();
      
      try {
          console.log("MEDIA: Requesting initial stream with constraints:", initialConstraints);
          mediaStream = await withTimeout(navigator.mediaDevices.getUserMedia(initialConstraints), 15000);
      } catch (err: any) {
          console.warn("MEDIA: Initial stream failed or timed out:", err);
          
          const isTimeout = err.message === 'TIMEOUT_MEDIA_START' || (err.message && err.message.toLowerCase().includes('timeout'));
          
          if (video || isTimeout) {
              console.log("MEDIA: Retrying with standard resolution and sequential requests...");
              try {
                  // Fallback strategy 1: Simple combined constraints
                  mediaStream = await withTimeout(navigator.mediaDevices.getUserMedia(getConstraints(true)), 15000);
              } catch (fallbackErr: any) {
                  console.error("MEDIA: Simple combined retry failed:", fallbackErr);
                  
                  // Sequential fallback if audio is requested
                  if (audio && video) {
                      console.log("MEDIA: Attempting sequential acquisition...");
                      try {
                          const audioOnly = await withTimeout(navigator.mediaDevices.getUserMedia({ audio: true }), 10000);
                          const videoOnly = await withTimeout(navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480 } }), 10000);
                          
                          mediaStream = new MediaStream([
                              ...audioOnly.getAudioTracks(),
                              ...videoOnly.getVideoTracks()
                          ]);
                      } catch (seqErr: any) {
                          throw seqErr;
                      }
                  } else {
                      throw fallbackErr;
                  }
              }
          } else {
              throw err;
          }
      }

      mediaStream.getTracks().forEach(t => activeTracksRef.current.add(t));
      
      // Enable tracks by default if they are present
      const hasAudio = mediaStream.getAudioTracks().length > 0;
      const hasVideo = mediaStream.getVideoTracks().length > 0;
      
      mediaStream.getAudioTracks().forEach(t => t.enabled = true);
      mediaStream.getVideoTracks().forEach(t => t.enabled = true);

      streamRef.current = mediaStream;
      setStream(mediaStream);
      setIsMicOn(hasAudio);
      setIsCamOn(hasVideo);

      // Request Wake Lock when stream is active
      requestWakeLock();

      return mediaStream;
    } catch (err: any) {
      console.error("Initial Stream Error", err);
      let errorMsg = "فشل الوصول للوسائط. يرجى التأكد من عدم استخدام الكاميرا/الميكروفون من قبل تطبيق آخر.";
      
      const errMsg = err.message || "";
      if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
          errorMsg = "تم رفض صلاحية الوصول للكاميرا أو الميكروفون. يرجى السماح للتطبيق بالوصول من إعدادات المتصفح.";
      } else if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') {
          errorMsg = "لم يتم العثور على كاميرا أو ميكروفون في جهازك.";
      } else if (err.name === 'NotReadableError' || err.name === 'TrackStartError' || errMsg.includes('Timeout')) {
          errorMsg = "حدث خطأ أثناء تشغيل الكاميرا (timeout). يرجى التأكد من إغلاق التطبيقات الأخرى التي تستخدم الكاميرا.";
      }
      setPermissionError(errorMsg);
      return null;
    } finally {
      setMediaLoading(false);
    }
  }, [stopAllTracks, requestWakeLock, isMediaLoading]);

  const toggleAudio = useCallback(async (enabled?: boolean) => {
    if (isMediaOperationPendingRef.current) return null;
    isMediaOperationPendingRef.current = true;
    try {
      if (streamRef.current) {
        const nextState = typeof enabled === 'boolean' ? enabled : !isMicOn;
        
        const audioTracks = streamRef.current.getAudioTracks();
        const hasLiveAudio = audioTracks.length > 0 && audioTracks.some(t => t.readyState === 'live');
        
        // If we want to turn on audio but don't have a live audio track
        if (nextState && !hasLiveAudio) {
          setIsMediaLoading(true);
          try {
            console.log("MEDIA: Requesting new audio track...");
            const constraints: MediaStreamConstraints = { 
                audio: {
                  echoCancellation: true,
                  noiseSuppression: true,
                  autoGainControl: true
                } 
            };

            const newStream = await navigator.mediaDevices.getUserMedia(constraints);
            
            // Add tracks to activeTracksRef
            newStream.getTracks().forEach(t => activeTracksRef.current.add(t));

            const audioTrack = newStream.getAudioTracks()[0];

            if (audioTrack) {
              // Stop and remove old audio tracks
              streamRef.current.getAudioTracks().forEach(t => {
                stopTrack(t);
                streamRef.current?.removeTrack(t);
              });
              streamRef.current.addTrack(audioTrack);
              
              const updatedStream = new MediaStream(streamRef.current.getTracks());
              streamRef.current = updatedStream;
              setStream(updatedStream);
              setIsMicOn(true);
              return updatedStream;
            }
          } catch (err) {
            console.error("Failed to add audio track:", err);
            setPermissionError("فشل الوصول للميكروفون.");
            return null;
          } finally {
            setIsMediaLoading(false);
          }
        } else {
          console.log(`MEDIA: Toggling existing audio tracks to ${nextState}`);
          streamRef.current.getAudioTracks().forEach(t => { t.enabled = nextState; });
          setIsMicOn(nextState);
          return streamRef.current;
        }
      }
      return null;
    } finally {
      isMediaOperationPendingRef.current = false;
    }
  }, [isMicOn, isCamOn, isBackCamera]);

  const toggleVideo = useCallback(async (enabled?: boolean, ensureAudio: boolean = true) => {
    if (isMediaOperationPendingRef.current) return null;
    isMediaOperationPendingRef.current = true;
    try {
      if (streamRef.current) {
        const nextState = typeof enabled === 'boolean' ? enabled : !isCamOn;
        
        const videoTracks = streamRef.current.getVideoTracks();
        const hasLiveVideo = videoTracks.length > 0 && videoTracks.some(t => t.readyState === 'live');
        
        // If we want to turn on video but don't have a live video track
        if (nextState && !hasLiveVideo) {
          setIsMediaLoading(true);
          try {
            console.log("MEDIA: Requesting new video track...");
            const constraints: MediaStreamConstraints = { 
                video: { 
                    width: { ideal: 1280, max: 1920 },
                    height: { ideal: 720, max: 1080 },
                    facingMode: isBackCamera ? 'environment' : 'user' 
                } 
            };
            
            const newStream = await navigator.mediaDevices.getUserMedia(constraints);
            
            // Add tracks to activeTracksRef
            newStream.getTracks().forEach(t => activeTracksRef.current.add(t));

            const videoTrack = newStream.getVideoTracks()[0];
            
            if (videoTrack) {
              // Stop and remove old video tracks
              streamRef.current.getVideoTracks().forEach(t => {
                stopTrack(t);
                streamRef.current?.removeTrack(t);
              });
              streamRef.current.addTrack(videoTrack);
              
              const updatedStream = new MediaStream(streamRef.current.getTracks());
              streamRef.current = updatedStream;
              setStream(updatedStream);
              setIsCamOn(true);
              return updatedStream;
            }
          } catch (err) {
            console.error("Failed to add video track:", err);
            setPermissionError("فشل الوصول للكاميرا.");
            return null;
          } finally {
            setIsMediaLoading(false);
          }
        } else {
          // Toggle existing video track
          console.log(`MEDIA: Toggling existing video tracks to ${nextState}`);
          streamRef.current.getVideoTracks().forEach(t => { t.enabled = nextState; });
          setIsCamOn(nextState);
          return streamRef.current;
        }
      }
      return null;
    } finally {
      isMediaOperationPendingRef.current = false;
    }
  }, [isCamOn, isMicOn, isBackCamera]);

  const switchCamera = useCallback(async () => {
    if (!streamRef.current || isMediaLoading) return;
    setIsMediaLoading(true);

    try {
      const currentVideoTrack = streamRef.current.getVideoTracks()[0];
      // If no video track, we can't switch "camera".
      if (!currentVideoTrack) {
          console.warn("No video track to switch.");
          return;
      }

      const newFacingMode = isBackCamera ? 'user' : 'environment';
      console.log(`Switching camera to: ${newFacingMode}`);

      // 1. Stop old video track FIRST to avoid "camera busy" errors on some devices
      currentVideoTrack.stop();
      streamRef.current.removeTrack(currentVideoTrack);

      // 2. Attempt to get new stream
      let newStream: MediaStream | null = null;
      try {
          newStream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: newFacingMode },
            audio: false
          });
      } catch (e) {
          console.error("Failed to get new stream:", e);
          // Try to recover the old camera if new one fails
          try {
             const oldFacingMode = isBackCamera ? 'environment' : 'user';
             newStream = await navigator.mediaDevices.getUserMedia({
                video: { facingMode: oldFacingMode },
                audio: false
             });
             // Revert state if we recovered old camera
             // But we need to throw/notify user that switch failed
             setPermissionError('تعذر تبديل الكاميرا، تمت العودة للكاميرا السابقة.');
          } catch (recoveryErr) {
             setPermissionError('فشل تشغيل الكاميرا. يرجى إعادة تشغيل التطبيق.');
             throw recoveryErr;
          }
      }

      if (!newStream) throw new Error("Failed to acquire new stream");

      const newVideoTrack = newStream.getVideoTracks()[0];
      if (!newVideoTrack) throw new Error("No video track in new stream");

      // 3. Ensure new track matches current enabled state
      newVideoTrack.enabled = isCamOn;

      // 4. Add new track to CURRENT stream object (preserves audio)
      streamRef.current.addTrack(newVideoTrack);

      // 5. Force React update
      const updatedStream = new MediaStream(streamRef.current.getTracks());
      streamRef.current = updatedStream;
      setStream(updatedStream);
      
      setIsBackCamera(!isBackCamera);

      return updatedStream;

    } catch (err) {
      console.error('Error switching camera:', err);
      setPermissionError('فشل تبديل الكاميرا. تأكد من عدم استخدام الكاميرا من قبل تطبيق آخر.');
    } finally {
      setIsMediaLoading(false);
    }
  }, [isBackCamera, isCamOn, isMediaLoading]);

  const toggleSpeaker = useCallback(async (enabled?: boolean) => {
    const nextState = typeof enabled === 'boolean' ? enabled : !isSpeakerOn;
    setIsSpeakerOn(nextState);
    
    if (Capacitor.isNativePlatform()) {
        const win = window as any;
        console.log(`MEDIA: Native speaker toggle: ${nextState}`);
        try {
            // Try our custom updated Proximity plugin first (Android 13 support)
            if (win.cordova && win.cordova.exec) {
                win.cordova.exec(null, null, "Proximity", "setSpeaker", [nextState]);
                console.log("MEDIA: Used Proximity.setSpeaker");
            }
            // Try SpeakerPhone plugin
            else if (win.SpeakerPhone && typeof win.SpeakerPhone.setSpeakerphoneOn === 'function') {
                win.SpeakerPhone.setSpeakerphoneOn(nextState);
                console.log("MEDIA: Used SpeakerPhone.setSpeakerphoneOn");
            } 
            // Try Speaker plugin (cordova-plugin-speaker)
            else if (win.Speaker && typeof win.Speaker.set === 'function') {
                win.Speaker.set(nextState);
                console.log("MEDIA: Used Speaker.set");
            }
            // Try window.plugins.speaker
            else if (win.plugins && win.plugins.speaker && typeof win.plugins.speaker.set === 'function') {
                win.plugins.speaker.set(nextState);
                console.log("MEDIA: Used window.plugins.speaker.set");
            }
            else {
                console.warn("MEDIA: No speaker control plugin found");
            }
        } catch (err) {
            console.error("MEDIA: Error toggling speakerphone", err);
        }
    }

    // Fallback/Web implementation: setSinkId is experimental and limited on mobile browsers.
    try {
        const audioElements = document.querySelectorAll('audio, video');
        for (const el of Array.from(audioElements)) {
            const mediaEl = el as any;
            if (mediaEl.setSinkId) {
                console.log(`MEDIA: Web setSinkId toggle requested: ${nextState}`);
            }
        }
    } catch (e) {
        console.warn("setSinkId not supported or failed", e);
    }
    
    return nextState;
  }, [isSpeakerOn]);

  const stopAll = useCallback(() => {
    stopAllTracks();
  }, [stopAllTracks]);

  const checkHardware = useCallback(async () => {
    if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) {
      return { hasMic: false, hasCam: false };
    }
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const hasMic = devices.some(d => d.kind === 'audioinput');
      const hasCam = devices.some(d => d.kind === 'videoinput');
      return { hasMic, hasCam };
    } catch (e) {
      console.warn("Hardware check failed", e);
      return { hasMic: true, hasCam: true }; // Assume true if check fails
    }
  }, []);

  const keepAliveIntervalRef = useRef<number | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);

  const startKeepAlive = useCallback(() => {
    if (keepAliveIntervalRef.current) return;
    
    console.log("MEDIA: Starting background keep-alive silent audio");
    const playSilent = () => {
      try {
        if (!audioContextRef.current) {
          const AudioCtx = (window as any).AudioContext || (window as any).webkitAudioContext;
          if (AudioCtx) audioContextRef.current = new AudioCtx();
        }
        const ctx = audioContextRef.current;
        if (!ctx) return;
        
        if (ctx.state === 'suspended') {
            ctx.resume().catch(() => {});
        }
        
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.frequency.setValueAtTime(0.1, ctx.currentTime);
        gain.gain.setValueAtTime(0.001, ctx.currentTime);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 1);
      } catch (e) {}
    };
    
    playSilent();
    keepAliveIntervalRef.current = window.setInterval(playSilent, 5000);
  }, []);

  const stopKeepAlive = useCallback(() => {
    if (keepAliveIntervalRef.current) {
      console.log("MEDIA: Stopping background keep-alive");
      clearInterval(keepAliveIntervalRef.current);
      keepAliveIntervalRef.current = null;
    }
  }, []);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      console.log("MEDIA: Hook unmounting, stopping all tracks...");
      stopAllTracks();
      stopKeepAlive();
    };
  }, [stopAllTracks, stopKeepAlive]);

  return useMemo(() => ({
    stream,
    setStream,
    streamRef,
    activeTracksRef,
    isMicOn,
    setIsMicOn,
    isCamOn,
    setIsCamOn,
    isBackCamera,
    isSpeakerOn,
    getInitialStream,
    toggleAudio,
    toggleVideo,
    toggleSpeaker,
    stopAll,
    checkHardware,
    switchCamera,
    permissionError,
    setPermissionError,
    isMediaLoading,
    isAudioPlaying,
    setIsAudioPlaying,
    startKeepAlive,
    stopKeepAlive
  }), [
    stream,
    setStream,
    isMicOn,
    setIsMicOn,
    isCamOn,
    setIsCamOn,
    isBackCamera,
    isSpeakerOn,
    getInitialStream,
    toggleAudio,
    toggleVideo,
    toggleSpeaker,
    stopAll,
    checkHardware,
    switchCamera,
    permissionError,
    setPermissionError,
    isMediaLoading,
    isAudioPlaying,
    startKeepAlive,
    stopKeepAlive
  ]);
};
