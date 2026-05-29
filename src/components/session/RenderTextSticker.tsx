import React from 'react';
import * as LucideIcons from 'lucide-react';

export interface AdvancedStickerConfig {
    isAdvanced: boolean;
    text1: string;
    text2?: string;
    fontFamily?: string;
    textColor?: string;
    bgColor?: string;
    bgGradient?: boolean;
    bgGradientTo?: string;
    borderWidth?: number;
    borderStyle?: 'solid' | 'dashed' | 'dotted' | 'double';
    borderColor?: string;
    borderRadius?: string;
    iconName?: string;
    iconPosition?: 'before' | 'after' | 'top' | 'bottom';
    iconColor?: string;
    badgeStyle?: 'banner' | 'pill' | 'ticket' | 'cloud' | 'shield' | 'bubble' | 'standard';
    glow?: boolean;
    skew?: 'none' | 'left' | 'right';
    fontSize1?: number;
    fontSize2?: number;
    strokeText?: boolean;
}

interface RenderTextStickerProps {
    content: string;
    className?: string;
    scale?: number; // scale multiplier for font-sizes (defaults to 1)
}

export const RenderTextSticker: React.FC<RenderTextStickerProps> = ({ content, className = '', scale = 1 }) => {
    let config: AdvancedStickerConfig | null = null;

    try {
        if (content.trim().startsWith('{') && content.trim().endsWith('}')) {
            const parsed = JSON.parse(content);
            if (parsed && typeof parsed === 'object' && (parsed.isAdvanced || parsed.text1)) {
                config = parsed as AdvancedStickerConfig;
            }
        }
    } catch (e) {
        config = null;
    }

    if (!config) {
        // Fallback for regular text stickers - render in a beautiful badge styling to keep it consistent
        return (
            <div 
                style={{ 
                    fontFamily: 'Cairo, Tajawal, sans-serif',
                    fontSize: `${13 * scale}px`,
                    background: '#10b981', 
                    color: '#022c22',
                    padding: `${6 * scale}px ${12 * scale}px`
                }}
                className={`font-black text-center whitespace-nowrap border-2 border-white rounded-xl shadow-md rotate-[-3deg] ${className}`}
            >
                {content}
            </div>
        );
    }

    // Default configuration values
    const text1 = config.text1 || '';
    const text2 = config.text2 || '';
    const fontFamily = config.fontFamily || 'Cairo';
    const textColor = config.textColor || '#000000';
    const bgColor = config.bgColor || '#10b981';
    const bgGradient = config.bgGradient || false;
    const bgGradientTo = config.bgGradientTo || '#14b8a6';
    const borderWidth = typeof config.borderWidth === 'number' ? config.borderWidth : 2;
    const borderStyle = config.borderStyle || 'solid';
    const borderColor = config.borderColor || '#ffffff';
    const borderRadius = config.borderRadius || '2xl';
    const iconName = config.iconName || '';
    const iconPosition = config.iconPosition || 'before';
    const iconColor = config.iconColor || textColor;
    const badgeStyle = config.badgeStyle || 'standard';
    const glow = config.glow || false;
    const skew = config.skew || 'none';
    const fontSize1 = (config.fontSize1 || 14) * scale;
    const fontSize2 = (config.fontSize2 || 10) * scale;
    const strokeText = config.strokeText || false;

    // Build container inline styles
    const containerStyle: React.CSSProperties = {
        fontFamily: fontFamily === 'Tajawal' ? 'Tajawal, sans-serif' : `'${fontFamily}', sans-serif`,
        color: textColor,
        borderWidth: `${borderWidth}px`,
        borderStyle: borderStyle,
        borderColor: borderColor,
        background: bgGradient ? `linear-gradient(135deg, ${bgColor}, ${bgGradientTo})` : bgColor,
        boxShadow: glow ? `0 0 20px ${bgColor}80, inset 0 2px 4px rgba(255,255,255,0.3)` : 'none',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        textAlign: 'center',
        padding: `${6 * scale}px ${12 * scale}px`,
        position: 'relative',
        transition: 'all 0.2s ease',
    };

    // Border Radius mapping
    let radiusClass = 'rounded-xl';
    if (borderRadius === 'none') radiusClass = 'rounded-none';
    else if (borderRadius === 'md') radiusClass = 'rounded-md';
    else if (borderRadius === 'lg') radiusClass = 'rounded-lg';
    else if (borderRadius === 'xl') radiusClass = 'rounded-xl';
    else if (borderRadius === '2xl') radiusClass = 'rounded-2xl';
    else if (borderRadius === '3xl') radiusClass = 'rounded-[24px]';
    else if (borderRadius === 'full') radiusClass = 'rounded-full px-6';

    // Skew styling
    let skewClass = '';
    if (skew === 'left') skewClass = '-rotate-[3deg]';
    else if (skew === 'right') skewClass = 'rotate-[3deg]';

    // Text Outline effect if checked
    const textShadowStyle = strokeText 
        ? { textShadow: '-1px -1px 0 #000, 1px -1px 0 #000, -1px 1px 0 #000, 1px 1px 0 #000, 0 2px 4px rgba(0,0,0,0.5)' } 
        : { textShadow: '0 1px 2px rgba(0,0,0,0.2)' };

    const IconElement = () => {
        if (!iconName) return null;
        const IconComp = (LucideIcons as any)[iconName];
        if (!IconComp || typeof IconComp !== 'function') return null;
        return (
            <IconComp 
                size={Math.max(14 * scale, fontSize1 * 1.1)} 
                color={iconColor}
                strokeWidth={2.5}
                className="shrink-0 transition-transform"
            />
        );
    };

    // Handle badge shapes
    let shapeStyle = '';
    if (badgeStyle === 'ticket') {
        shapeStyle = 'clip-path-ticket';
    } else if (badgeStyle === 'shield') {
        shapeStyle = 'clip-path-shield';
    } else if (badgeStyle === 'bubble') {
        shapeStyle = 'after:content-[""] after:absolute after:bottom-[-8px] after:right-[20px] after:border-[8px] after:border-t-[inherit] after:border-r-transparent after:border-l-transparent after:border-b-transparent';
    }

    // Build children layout depending on Icon Position
    const renderContent = () => {
        const hasText2 = !!text2.trim();
        const mainTextNode = (
            <span 
                style={{ fontSize: `${fontSize1}px`, ...textShadowStyle }}
                className="font-black leading-tight break-words tracking-wide"
            >
                {text1}
            </span>
        );

        const subTextNode = hasText2 && (
            <span 
                style={{ fontSize: `${fontSize2}px`, opacity: 0.85, ...textShadowStyle }}
                className="font-bold leading-none break-words mt-0.5 tracking-wider"
            >
                {text2}
            </span>
        );

        if (iconPosition === 'top') {
            return (
                <div className="flex flex-col items-center gap-1 w-full justify-center">
                    <IconElement />
                    <div className="flex flex-col items-center">
                        {mainTextNode}
                        {subTextNode}
                    </div>
                </div>
            );
        } else if (iconPosition === 'bottom') {
            return (
                <div className="flex flex-col items-center gap-1 w-full justify-center">
                    <div className="flex flex-col items-center">
                        {mainTextNode}
                        {subTextNode}
                    </div>
                    <IconElement />
                </div>
            );
        } else if (iconPosition === 'before') {
            return (
                <div className="flex items-center gap-2 w-full justify-center">
                    <IconElement />
                    <div className="flex flex-col items-center">
                        {mainTextNode}
                        {subTextNode}
                    </div>
                </div>
            );
        } else { // 'after'
            return (
                <div className="flex items-center gap-2 w-full justify-center">
                    <div className="flex flex-col items-center">
                        {mainTextNode}
                        {subTextNode}
                    </div>
                    <IconElement />
                </div>
            );
        }
    };

    return (
        <div 
            style={containerStyle} 
            className={`select-none shadow-md hover:shadow-lg transition-all duration-200 border-2 ${radiusClass} ${skewClass} ${shapeStyle} ${className}`}
        >
            {renderContent()}
        </div>
    );
};
