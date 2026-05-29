
import React from 'react';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
  fullWidth?: boolean;
  icon?: React.ReactNode;
  orientation?: 'horizontal' | 'vertical'; // New prop for layout direction
}

export const Button: React.FC<ButtonProps> = ({ 
  children, 
  variant = 'primary', 
  fullWidth = false, 
  icon,
  orientation = 'horizontal',
  className = '',
  ...props 
}) => {
  const isVertical = orientation === 'vertical';
  
  // Dynamic classes based on orientation
  const baseStyle = `flex items-center justify-center rounded-2xl font-bold transition-all duration-200 active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed ${
    isVertical 
      ? 'flex-col gap-3 py-8' // Vertical layout
      : 'flex-row gap-2 px-6 py-4' // Horizontal layout (Default)
  }`;
  
  const variants = {
    primary: "bg-brand-accent text-brand-dark hover:bg-emerald-400 shadow-[0_0_20px_rgba(16,185,129,0.3)]",
    secondary: "bg-brand-lightSurface text-brand-textDark border border-slate-200 hover:bg-slate-300 dark:bg-brand-surface dark:text-brand-text dark:border-brand-muted/20 dark:hover:bg-slate-700",
    danger: "bg-brand-danger text-white hover:bg-rose-600 shadow-[0_0_20px_rgba(244,63,94,0.3)]",
    ghost: "bg-transparent text-slate-500 dark:text-brand-muted hover:text-brand-textDark dark:hover:text-brand-text",
  };

  // Icon container size
  const iconContainerClass = isVertical ? "mb-1 scale-125" : "w-5 h-5";

  return (
    <button 
      className={`${baseStyle} ${variants[variant]} ${fullWidth ? 'w-full' : ''} ${className}`}
      {...props}
    >
      {icon && (
        <span className={`flex items-center justify-center ${iconContainerClass}`}>
          {icon}
        </span>
      )}
      <span className={isVertical ? "text-xl tracking-tight" : "text-lg"}>{children}</span>
    </button>
  );
};
