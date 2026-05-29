import React, { useState } from 'react';
import { ChatMessage } from '../../types';

export const SwipeableMessage: React.FC<{
    msg: ChatMessage;
    children: React.ReactNode;
    onSwipe: (msg: ChatMessage) => void;
    isMe: boolean;
}> = ({ msg, children, onSwipe, isMe }) => {
    const [startX, setStartX] = useState(0);
    const [currentX, setCurrentX] = useState(0);
    const [isDragging, setIsDragging] = useState(false);

    const handleTouchStart = (e: React.TouchEvent) => {
        setStartX(e.touches[0].clientX);
        setIsDragging(true);
    };

    const handleTouchMove = (e: React.TouchEvent) => {
        if (!isDragging) return;
        const diff = e.touches[0].clientX - startX;
        
        // isMe (Right side in RTL) -> Swipe Left (negative diff)
        // !isMe (Left side in RTL) -> Swipe Right (positive diff)
        if (isMe) {
            if (diff < 0) setCurrentX(diff);
        } else {
            if (diff > 0) setCurrentX(diff);
        }
    };

    const handleTouchEnd = () => {
        setIsDragging(false);
        const threshold = 60;
        const triggered = isMe ? (currentX < -threshold) : (currentX > threshold);

        if (triggered) {
            if (navigator.vibrate) navigator.vibrate(30);
            onSwipe(msg);
        }
        setCurrentX(0);
    };

    return (
        <div
            className={`touch-pan-y will-change-transform relative w-full flex ${isMe ? 'justify-start' : 'justify-end'}`}
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchMove}
            onTouchEnd={handleTouchEnd}
            style={{
                transform: `translateX(${currentX}px)`,
                opacity: Math.max(0, 1 - Math.abs(currentX) / 200),
                transition: isDragging ? 'none' : 'transform 0.3s ease-out, opacity 0.3s ease-out'
            }}
        >
            {children}
        </div>
    );
};
