import React, { useState, useRef, useEffect } from 'react';
import { RefreshCw } from 'lucide-react';

interface DraggableLocalVideoProps {
  stream: MediaStream | null;
  enabled: boolean;
  isBackCamera: boolean;
  onFlipCamera?: () => void;
  // Extended props for swapping feeds
  remoteStream?: MediaStream | null;
  remoteEnabled?: boolean;
  isSwapped?: boolean;
  onToggleSwap?: () => void;
}

export const DraggableLocalVideo: React.FC<DraggableLocalVideoProps> = ({ 
  stream, 
  enabled, 
  isBackCamera, 
  onFlipCamera,
  remoteStream = null,
  remoteEnabled = false,
  isSwapped = false,
  onToggleSwap
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  
  // Default position: Top Right
  const [position, setPosition] = useState({ x: window.innerWidth - 130, y: 100 });
  const [isDragging, setIsDragging] = useState(false);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [showControls, setShowControls] = useState(false);
  const controlsTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Drag start trackers to calculate click/tap threshold
  const dragStartRef = useRef<{ x: number; y: number } | null>(null);
  const pointerDownTimeRef = useRef<number>(0);

  const currentStream = isSwapped ? remoteStream : stream;
  const isCurrentEnabled = isSwapped ? remoteEnabled : enabled;

  const handleInteraction = () => {
      setShowControls(true);
      if (controlsTimeoutRef.current) clearTimeout(controlsTimeoutRef.current);
      controlsTimeoutRef.current = setTimeout(() => setShowControls(false), 3000);
  };

  useEffect(() => {
    const video = videoRef.current;
    if (video && currentStream && isCurrentEnabled) {
        if (video.srcObject !== currentStream) {
            video.srcObject = currentStream;
            video.muted = true; // Always mute PiP to avoid duplicates
            video.play().catch(() => {});
        }
    } else if (video) {
        video.srcObject = null;
    }
  }, [currentStream, isCurrentEnabled]);

  // Unified logic to calculate new position
  const updatePosition = (clientX: number, clientY: number) => {
      const width = 112; // w-28 (approx 112px)
      const height = 160; // h-40 (approx 160px)
      const padding = 16;
      
      const containerRect = containerRef.current?.parentElement?.getBoundingClientRect();
      const maxX = (containerRect?.width || window.innerWidth) - width - padding;
      const maxY = (containerRect?.height || window.innerHeight) - height - padding;

      const newX = clientX - offset.x;
      const newY = clientY - offset.y;

      setPosition({
          x: Math.max(padding, Math.min(newX, maxX)),
          y: Math.max(padding, Math.min(newY, maxY))
      });
  };

  // --- POINTER EVENTS (Desktop / Modern Web) ---
  const handlePointerDown = (e: React.PointerEvent) => {
      e.preventDefault(); e.stopPropagation();
      handleInteraction();
      
      dragStartRef.current = { x: e.clientX, y: e.clientY };
      pointerDownTimeRef.current = Date.now();
      
      const container = containerRef.current;
      if (container) {
          const rect = container.getBoundingClientRect();
          setOffset({ x: e.clientX - rect.left, y: e.clientY - rect.top });
          container.setPointerCapture(e.pointerId);
      }
      setIsDragging(true);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
      if (!isDragging) return;
      e.preventDefault();
      updatePosition(e.clientX, e.clientY);
  };

  const handlePointerUp = (e: React.PointerEvent) => {
      setIsDragging(false);
      const container = containerRef.current;
      if (container) container.releasePointerCapture(e.pointerId);

      // Check tap/click action
      const dragStart = dragStartRef.current;
      const downTime = pointerDownTimeRef.current;
      if (dragStart && downTime) {
          const dist = Math.sqrt(Math.pow(e.clientX - dragStart.x, 2) + Math.pow(e.clientY - dragStart.y, 2));
          const duration = Date.now() - downTime;
          // It's a click if they didn't drag it more than 8 pixels, and clicked swift
          if (dist < 8 && duration < 300) {
              if (onToggleSwap) {
                  onToggleSwap();
              }
          }
      }
  };

  // --- TOUCH EVENTS (Mobile Native Fallback) ---
  const handleTouchStart = (e: React.TouchEvent) => {
      handleInteraction();
      const touch = e.touches[0];
      dragStartRef.current = { x: touch.clientX, y: touch.clientY };
      pointerDownTimeRef.current = Date.now();
      
      const container = containerRef.current;
      if (container) {
          const rect = container.getBoundingClientRect();
          setOffset({ x: touch.clientX - rect.left, y: touch.clientY - rect.top });
      }
      setIsDragging(true);
  };

  const handleTouchMove = (e: React.TouchEvent) => {
      if (!isDragging) return;
      if(e.cancelable) e.preventDefault(); 
      const touch = e.touches[0];
      updatePosition(touch.clientX, touch.clientY);
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
      setIsDragging(false);
      
      const dragStart = dragStartRef.current;
      const downTime = pointerDownTimeRef.current;
      if (dragStart && downTime) {
          const touch = e.changedTouches?.[0];
          if (touch) {
              const dist = Math.sqrt(Math.pow(touch.clientX - dragStart.x, 2) + Math.pow(touch.clientY - dragStart.y, 2));
              const duration = Date.now() - downTime;
              if (dist < 10 && duration < 300) {
                  if (onToggleSwap) {
                      onToggleSwap();
                  }
              }
          } else {
              if (Date.now() - downTime < 250) {
                  if (onToggleSwap) {
                      onToggleSwap();
                  }
              }
          }
      }
  };

  if (!isCurrentEnabled || !currentStream) return null;

  const isMirrored = !isSwapped && !isBackCamera;

  return (
    <div 
        ref={containerRef}
        // Pointer Events
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        // Touch Events
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        style={{ 
            left: `${position.x}px`, 
            top: `${position.y}px`,
            touchAction: 'none',
            cursor: isDragging ? 'grabbing' : 'grab'
        }}
        className={`fixed w-28 h-40 bg-black rounded-2xl overflow-hidden shadow-2xl border-2 border-white/20 z-[120] transition-transform duration-75 ${isDragging ? 'scale-105 shadow-emerald-500/30 border-emerald-500/50' : 'scale-100 hover:border-white/40'}`}
    >
        <video 
            ref={videoRef} 
            autoPlay 
            muted 
            playsInline 
            className={`w-full h-full object-cover pointer-events-none select-none transition-transform duration-300 ${isMirrored ? 'transform scale-x-[-1]' : ''}`} 
        />

        {/* Dynamic Label Tag */}
        <div className="absolute top-2 left-2 bg-black/60 backdrop-blur-md text-[9px] font-black text-white px-2 py-0.5 rounded-full z-10 pointer-events-none border border-white/10 select-none animate-fade-in">
          {isSwapped ? "الطرف الآخر" : "أنت"}
        </div>
        
        {/* Swap Controls Overlay */}
        <div className={`absolute inset-0 bg-black/40 flex flex-col items-center justify-center text-center p-2 transition-opacity duration-300 pointer-events-none z-10 ${showControls && !isDragging ? 'opacity-100' : 'opacity-0'}`}>
            <span className="text-[10px] font-black text-white bg-black/60 backdrop-blur-sm border border-white/10 px-2 py-1 rounded-xl shadow-lg leading-none">اضغط للتبديل</span>
        </div>

        {/* Camera Flip Button (Only show if local stream is currently inside PiP) */}
        {!isSwapped && onFlipCamera && (
            <div 
                className={`absolute inset-0 flex items-center justify-center bg-black/40 transition-opacity duration-300 z-20 ${showControls && !isDragging ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'}`}
                onClick={(e) => {
                    e.stopPropagation();
                    onFlipCamera();
                    handleInteraction();
                }}
            >
                <button className="w-12 h-12 bg-white/20 rounded-full flex items-center justify-center text-white hover:bg-white/30 active:scale-95 transition-all">
                    <RefreshCw size={24} className={isDragging ? '' : 'animate-spin-slow'} />
                </button>
            </div>
        )}

        {/* Grip Indicator */}
        <div className="absolute bottom-2 left-1/2 -translate-x-1/2 w-8 h-1 bg-white/30 rounded-full pointer-events-none"></div>
    </div>
  );
};
