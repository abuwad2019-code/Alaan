import React, { useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import { Loader2, Image as ImageIcon } from 'lucide-react';

export interface QRScannerProps {
    onScan: (data: string) => void;
    onClose: () => void;
    title?: string;
    subtitle?: string;
}

export const QRScanner: React.FC<QRScannerProps> = ({ onScan, onClose, title, subtitle }) => {
    const videoRef = useRef<HTMLVideoElement>(null);
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        let stream: MediaStream | null = null;
        let animationFrameId: number;

        const startCamera = async () => {
            try {
                stream = await navigator.mediaDevices.getUserMedia({ 
                    video: { facingMode: 'environment' } 
                });
                
                if (videoRef.current) {
                    videoRef.current.srcObject = stream;
                    videoRef.current.setAttribute('playsinline', 'true');
                    
                    videoRef.current.onloadedmetadata = () => {
                        videoRef.current?.play().catch(e => console.warn("QR Scanner play error:", e));
                        setLoading(false);
                        scanFrame();
                    };
                }
            } catch (err) {
                console.error("QR Scanner Camera Error:", err);
                setError("عذراً، لا يمكن الوصول للكاميرا. تأكد من منح الصلاحيات.");
                setLoading(false);
            }
        };

        startCamera();

        const scanFrame = () => {
            const video = videoRef.current;
            const canvas = canvasRef.current;

            if (video && canvas && video.readyState === video.HAVE_ENOUGH_DATA) {
                canvas.width = video.videoWidth;
                canvas.height = video.videoHeight;
                const ctx = canvas.getContext('2d');
                
                if (ctx) {
                    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
                    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
                    
                    let code = jsQR(imageData.data, imageData.width, imageData.height, {
                        inversionAttempts: "dontInvert",
                    });

                    if (code && code.data) {
                        onScan(code.data);
                        return; // Stop scanning once found
                    }
                }
            }
            animationFrameId = requestAnimationFrame(scanFrame);
        };

        return () => {
            if (animationFrameId) cancelAnimationFrame(animationFrameId);
            if (stream) {
                stream.getTracks().forEach(track => track.stop());
            }
        };
    }, [onScan]);

    const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = (event) => {
            const img = new Image();
            img.onload = () => {
                const canvas = document.createElement('canvas');
                const MAX_WIDTH = 1000;
                let width = img.width;
                let height = img.height;

                if (width > MAX_WIDTH) {
                    height = Math.round((height * MAX_WIDTH) / width);
                    width = MAX_WIDTH;
                }

                canvas.width = width;
                canvas.height = height;
                const ctx = canvas.getContext('2d');
                if (ctx) {
                    ctx.drawImage(img, 0, 0, width, height);
                    const imageData = ctx.getImageData(0, 0, width, height);
                    
                    let code = jsQR(imageData.data, imageData.width, imageData.height, {
                        inversionAttempts: "dontInvert",
                    });

                    if (!code) {
                        code = jsQR(imageData.data, imageData.width, imageData.height, {
                            inversionAttempts: "attemptBoth",
                        });
                    }

                    if (code && code.data) {
                        onScan(code.data);
                    } else {
                        setError("لم يتم العثور على رمز QR صحيح في الصورة");
                        setTimeout(() => setError(null), 3000);
                    }
                }
            };
            img.src = event.target?.result as string;
        };
        reader.readAsDataURL(file);
        
        // Reset file input
        if (fileInputRef.current) {
            fileInputRef.current.value = '';
        }
    };

    return (
        <div className="relative w-full h-full flex flex-col items-center justify-center bg-black overflow-hidden">
            <video 
                ref={videoRef} 
                className="absolute inset-0 w-full h-full object-cover"
            />
            <canvas ref={canvasRef} className="hidden" />
            <input 
                type="file" 
                accept="image/*" 
                ref={fileInputRef}
                onChange={handleImageUpload}
                className="hidden"
            />
            
            <div className="absolute inset-0 z-10 flex flex-col items-center justify-center pointer-events-none">
                <div className="w-64 h-64 border-2 border-white/50 rounded-3xl relative">
                    <div className="absolute -top-1 -left-1 w-8 h-8 border-t-4 border-l-4 border-brand-accent rounded-tl-3xl"></div>
                    <div className="absolute -top-1 -right-1 w-8 h-8 border-t-4 border-r-4 border-brand-accent rounded-tr-3xl"></div>
                    <div className="absolute -bottom-1 -left-1 w-8 h-8 border-b-4 border-l-4 border-brand-accent rounded-bl-3xl"></div>
                    <div className="absolute -bottom-1 -right-1 w-8 h-8 border-b-4 border-r-4 border-brand-accent rounded-br-3xl"></div>
                    <div className="w-full h-0.5 bg-brand-accent/50 animate-scan pointer-events-none"></div>
                </div>
            </div>

            <div className="absolute bottom-12 left-0 right-0 z-20 flex flex-col items-center gap-4 text-center px-6 pointer-events-auto">
                <div className="flex flex-col items-center gap-2">
                    {title && <h3 className="text-white font-bold text-xl drop-shadow-md">{title}</h3>}
                    {subtitle && <p className="text-white/80 text-sm drop-shadow-md pointer-events-none">{subtitle}</p>}
                </div>
                
                {error && <p className="text-rose-400 font-bold bg-black/50 px-4 py-2 rounded-xl text-sm max-w-xs">{error}</p>}
                
                {loading && !error && (
                    <div className="flex flex-col items-center gap-2 text-white mt-2 pointer-events-none">
                        <Loader2 className="w-6 h-6 animate-spin" />
                    </div>
                )}

                <button 
                    onClick={() => fileInputRef.current?.click()}
                    className="mt-4 flex items-center justify-center gap-2 bg-white/20 hover:bg-white/30 backdrop-blur-md text-white px-6 py-3 rounded-2xl font-bold transition-colors w-full max-w-[200px]"
                >
                    <ImageIcon size={20} />
                    <span>مسح من الصور</span>
                </button>
            </div>
        </div>
    );
};
