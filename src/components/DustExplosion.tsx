import React, { useEffect, useState } from 'react';

interface Particle {
    id: number;
    x: number;
    y: number;
    vx: number;
    vy: number;
    size: number;
    color: string;
    opacity: number;
}

interface DustExplosionProps {
    x: number;
    y: number;
    onComplete: () => void;
}

export const DustExplosion: React.FC<DustExplosionProps> = ({ x, y, onComplete }) => {
    const [particles, setParticles] = useState<Particle[]>([]);
    const [shockwave, setShockwave] = useState(false);

    useEffect(() => {
        const colors = ['#f43f5e', '#fb7185', '#fda4af', '#fff1f2', '#ffffff'];
        const initialParticles: Particle[] = [];
        
        // More particles for a bigger effect
        for (let i = 0; i < 50; i++) {
            const angle = Math.random() * Math.PI * 2;
            const speed = Math.random() * 10 + 5; // Faster
            const isShard = Math.random() > 0.7;
            initialParticles.push({
                id: i,
                x: x,
                y: y,
                vx: Math.cos(angle) * speed,
                vy: Math.sin(angle) * speed,
                size: isShard ? Math.random() * 12 + 6 : Math.random() * 6 + 2,
                color: colors[Math.floor(Math.random() * colors.length)],
                opacity: 1
            });
        }
        
        setParticles(initialParticles);
        setShockwave(true);

        const startTime = Date.now();
        const duration = 800; // Slightly longer

        const animate = () => {
            const elapsed = Date.now() - startTime;
            if (elapsed > duration) {
                onComplete();
                return;
            }

            const progress = elapsed / duration;

            setParticles(prev => prev.map(p => ({
                ...p,
                x: p.x + p.vx,
                y: p.y + p.vy,
                vy: p.vy + 0.15, // stronger gravity
                vx: p.vx * 0.98, // air resistance
                opacity: 1 - progress,
                size: p.size * (1 - progress * 0.7)
            })));

            requestAnimationFrame(animate);
        };

        const animationId = requestAnimationFrame(animate);
        return () => cancelAnimationFrame(animationId);
    }, [x, y, onComplete]);

    return (
        <div className="fixed inset-0 pointer-events-none z-[9999]">
            {/* Shockwave effect */}
            {shockwave && (
                <div 
                    className="absolute rounded-full border-2 border-white/30 animate-ping"
                    style={{
                        left: x,
                        top: y,
                        width: 100,
                        height: 100,
                        transform: 'translate(-50%, -50%)',
                        animationDuration: '0.5s'
                    }}
                />
            )}
            
            {particles.map(p => (
                <div
                    key={p.id}
                    className="absolute rounded-sm" // Square-ish shards
                    style={{
                        left: p.x,
                        top: p.y,
                        width: p.size,
                        height: p.size,
                        backgroundColor: p.color,
                        opacity: p.opacity,
                        transform: `translate(-50%, -50%) rotate(${p.x * 2}deg) scale(${p.size > 8 ? 1.2 : 1})`,
                        boxShadow: '0 0 4px rgba(255,255,255,0.5)',
                        borderRadius: p.size > 8 ? '2px' : '50%'
                    }}
                />
            ))}
        </div>
    );
};
