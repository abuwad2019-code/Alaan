import { useState, useRef, useCallback, useEffect } from 'react';

interface AudioRecorderHook {
    isRecording: boolean;
    isPreparing: boolean;
    recordingDuration: number;
    startRecording: () => Promise<void>;
    stopRecording: () => Promise<Blob | null>;
    cancelRecording: () => void;
    visualizerData: number[];
}

export const useAudioRecorder = (): AudioRecorderHook => {
    const [isRecording, setIsRecording] = useState(false);
    const [isPreparing, setIsPreparing] = useState(false);
    const [recordingDuration, setRecordingDuration] = useState(0);
    const [visualizerData, setVisualizerData] = useState<number[]>(new Array(20).fill(10));
    
    const mediaRecorderRef = useRef<MediaRecorder | null>(null);
    const chunksRef = useRef<Blob[]>([]);
    const timerRef = useRef<NodeJS.Timeout | null>(null);
    const animationRef = useRef<number | null>(null);
    const analyserRef = useRef<AnalyserNode | null>(null);
    const streamRef = useRef<MediaStream | null>(null);

    const audioContextRef = useRef<AudioContext | null>(null);
    const shouldStopTracksRef = useRef(false);
    const isInitializingRef = useRef(false);
    const shouldStopImmediatelyRef = useRef(false);

    const startRecording = useCallback(async () => {
        if (isRecording || isInitializingRef.current) return;

        try {
            isInitializingRef.current = true;
            setIsPreparing(true);
            shouldStopImmediatelyRef.current = false;

            let stream: MediaStream | null = null;
            shouldStopTracksRef.current = false;

            // Always request a new stream for recording to avoid silence/WebRTC conflicts
            try {
                console.log("Recorder: Requesting new stream...");
                stream = await navigator.mediaDevices.getUserMedia({ audio: true });
                shouldStopTracksRef.current = true;
            } catch (err) {
                console.error("Recorder: Failed to getUserMedia", err);
                isInitializingRef.current = false;
                setIsPreparing(false);
                throw err; // Cannot proceed without a stream
            }

            // Check if cancelled after getUserMedia
            if (shouldStopImmediatelyRef.current) {
                console.log("Recorder: Cancelled after getUserMedia");
                if (stream && shouldStopTracksRef.current) {
                    stream.getTracks().forEach(track => track.stop());
                }
                isInitializingRef.current = false;
                setIsPreparing(false);
                shouldStopImmediatelyRef.current = false;
                return;
            }

            streamRef.current = stream;
            
            // 3. Initialize MediaRecorder with fallback
            let mediaRecorder: MediaRecorder;
            
            try {
                const options: MediaRecorderOptions = {};
                if (MediaRecorder.isTypeSupported('audio/webm;codecs=opus')) {
                    options.mimeType = 'audio/webm;codecs=opus';
                } else if (MediaRecorder.isTypeSupported('audio/mp4')) {
                    options.mimeType = 'audio/mp4';
                }
                
                try {
                    mediaRecorder = new MediaRecorder(stream, options);
                } catch (e) {
                    console.warn("Recorder: Failed with options, trying default", e);
                    mediaRecorder = new MediaRecorder(stream);
                }
            } catch (e) {
                console.error("Recorder: Failed to create MediaRecorder", e);
                isInitializingRef.current = false;
                setIsPreparing(false);
                throw e;
            }

            mediaRecorderRef.current = mediaRecorder;
            chunksRef.current = [];

            mediaRecorder.ondataavailable = (e) => {
                if (e.data.size > 0) chunksRef.current.push(e.data);
            };

            mediaRecorder.start(100); // Collect chunks every 100ms
            setIsRecording(true);
            setIsPreparing(false);
            setRecordingDuration(0);
            isInitializingRef.current = false;

            // Timer for duration
            timerRef.current = setInterval(() => {
                setRecordingDuration(prev => prev + 1);
            }, 1000);

            // Visualizer setup (non-critical)
            try {
                if (!audioContextRef.current) {
                    audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
                }
                
                if (audioContextRef.current.state === 'suspended') {
                    await audioContextRef.current.resume();
                }

                const source = audioContextRef.current.createMediaStreamSource(stream);
                const analyser = audioContextRef.current.createAnalyser();
                analyser.fftSize = 64;
                source.connect(analyser);
                analyserRef.current = analyser;

                const updateVisualizer = () => {
                    if (!analyserRef.current) return;
                    const dataArray = new Uint8Array(analyserRef.current.frequencyBinCount);
                    analyserRef.current.getByteFrequencyData(dataArray);
                    
                    // Normalize and pick a few bars
                    const bars = [];
                    const step = Math.floor(dataArray.length / 20);
                    for (let i = 0; i < 20; i++) {
                        const val = dataArray[i * step] || 0;
                        bars.push(Math.max(10, val / 2)); // Min height 10
                    }
                    setVisualizerData(bars);
                    animationRef.current = requestAnimationFrame(updateVisualizer);
                };
                updateVisualizer();
            } catch (e) {
                console.warn("Visualizer setup failed (non-critical):", e);
            }

        } catch (err) {
            console.error("Error starting recording:", err);
            setIsRecording(false);
            setIsPreparing(false);
            isInitializingRef.current = false;
            // Ensure cleanup if we failed halfway
            if (streamRef.current && shouldStopTracksRef.current) {
                streamRef.current.getTracks().forEach(track => track.stop());
            }
            streamRef.current = null;
        }
    }, [isRecording]);

    const cleanup = useCallback(() => {
        setIsRecording(false);
        setRecordingDuration(0);
        setVisualizerData(new Array(20).fill(10));
        isInitializingRef.current = false;
        // Do NOT reset shouldStopImmediatelyRef here, let startRecording read it and reset it if needed.
        
        if (timerRef.current) {
            clearInterval(timerRef.current);
            timerRef.current = null;
        }
        if (animationRef.current) {
            cancelAnimationFrame(animationRef.current);
            animationRef.current = null;
        }
        
        // Stop the tracks of the cloned/created stream
        if (streamRef.current && shouldStopTracksRef.current) {
            streamRef.current.getTracks().forEach(track => track.stop());
        }
        streamRef.current = null;
        
        mediaRecorderRef.current = null;
        // Do NOT clear chunksRef here immediately if we need them for blob creation
        // But since cleanup is called after blob creation, it's fine.
        // chunksRef.current = []; 
        
        if (audioContextRef.current) {
             // Don't close the global context, just suspend or disconnect? 
             // Actually closing it is fine if we recreate it, but better to keep it.
             // For now, let's just leave it open or close it if we want to be strict.
             // Re-creating AudioContext can be expensive/limited on some browsers.
             // Let's NOT close it, just let it be.
        }
        analyserRef.current = null;
    }, []);

    const stopRecording = useCallback(async (): Promise<Blob | null> => {
        // If still initializing, signal to stop immediately when ready
        if (isInitializingRef.current) {
            console.log("Recorder: Stop requested while initializing");
            shouldStopImmediatelyRef.current = true;
            return null;
        }

        return new Promise((resolve) => {
            if (!mediaRecorderRef.current || mediaRecorderRef.current.state === 'inactive') {
                resolve(null);
                return;
            }

            const mimeType = mediaRecorderRef.current.mimeType;

            mediaRecorderRef.current.onstop = () => {
                const blob = new Blob(chunksRef.current, { type: mimeType });
                chunksRef.current = []; // Clear chunks after blob creation
                cleanup();
                if (blob.size > 0) {
                    resolve(blob);
                } else {
                    resolve(null);
                }
            };

            mediaRecorderRef.current.stop();
        });
    }, [cleanup]);

    const cancelRecording = useCallback(() => {
        if (isInitializingRef.current) {
            shouldStopImmediatelyRef.current = true;
        }
        if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
            mediaRecorderRef.current.stop();
        }
        cleanup();
    }, [cleanup]);

    useEffect(() => {
        return () => {
            cancelRecording();
        };
    }, [cancelRecording]);

    return {
        isRecording,
        isPreparing,
        recordingDuration,
        startRecording,
        stopRecording,
        cancelRecording,
        visualizerData
    };
};
