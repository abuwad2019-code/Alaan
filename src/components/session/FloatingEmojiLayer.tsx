import React from 'react';
import * as LucideIcons from 'lucide-react';
import { FloatingEmoji } from '../../types';
import { RenderTextSticker } from './RenderTextSticker';

interface FloatingEmojiLayerProps {
  emojis: FloatingEmoji[];
}

export const FloatingEmojiLayer: React.FC<FloatingEmojiLayerProps> = ({ emojis }) => {
  return (
    <div className="absolute inset-0 z-[120] pointer-events-none overflow-hidden">
      {emojis.map(fe => (
        <div 
          key={fe.id} 
          className="absolute bottom-10 animate-float-up opacity-0 text-center flex items-center justify-center" 
          style={{ 
            left: `${fe.left}%`, 
            '--tw-rotate': `${fe.rotateStart}deg`, 
            '--tw-rotate-end': `${fe.rotateEnd}deg` 
          } as React.CSSProperties}
        >
          {fe.type === 'emoji' || !fe.type ? (
              <span className="text-7xl">{fe.emoji}</span>
          ) : fe.type === 'icon' ? (
              (() => {
                  const IconComp = (LucideIcons as any)[fe.emoji];
                  return IconComp ? <IconComp size={64} className="text-emerald-500 fill-emerald-500/20" /> : null;
              })()
          ) : fe.type === 'image' ? (
              <img src={fe.emoji} alt="floating sticker" className="w-20 h-20 object-contain drop-shadow-2xl" />
          ) : fe.type === 'text' ? (
              <RenderTextSticker content={fe.emoji} scale={1.8} className="shadow-2xl max-w-[280px]" />
          ) : null}
        </div>
      ))}
    </div>
  );
};
