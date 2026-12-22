import React from 'react';
import { Loader2 } from 'lucide-react';
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost' | 'outline';
  size?: 'sm' | 'md' | 'lg';
  isLoading?: boolean;
  icon?: React.ReactNode;
}

export const Button: React.FC<ButtonProps> = ({
  children,
  className,
  variant = 'primary',
  size = 'md',
  isLoading = false,
  icon,
  disabled,
  ...props
}) => {
  const baseStyles = 'inline-flex items-center justify-center gap-2 font-semibold rounded-md transition-colors duration-150 focus:outline-none focus:ring-2 focus:ring-offset-1 disabled:opacity-50 disabled:pointer-events-none tracking-wide';

  const sizeStyles = {
    sm: 'px-2.5 py-1.5 text-xs',
    md: 'px-3.5 py-2 text-xs',
    lg: 'px-4.5 py-2.5 text-sm',
  };

  const variantStyles = {
    primary: 'bg-[#0F1E36] hover:bg-[#162B4D] active:bg-[#0B1526] text-white dark:bg-[#1D4ED8] dark:hover:bg-[#1E40AF] dark:text-white shadow-subtle border border-[#0B1526]/40 dark:border-blue-500/30 focus:ring-[#1D4ED8]/30',
    secondary: 'bg-white dark:bg-[#121C30] border border-[#CBD5E1] dark:border-[#24324D] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#182540] hover:border-slate-400/70 focus:ring-slate-400/30 shadow-subtle',
    danger: 'bg-rose-700 hover:bg-rose-800 active:bg-rose-900 text-white shadow-subtle border border-rose-800/60 focus:ring-rose-600/30',
    outline: 'border border-[#CBD5E1] dark:border-[#24324D] text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#121C30] focus:ring-slate-400/30',
    ghost: 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#121C30] focus:ring-slate-400/30',
  };

  return (
    <button
      className={twMerge(clsx(baseStyles, sizeStyles[size], variantStyles[variant], className))}
      disabled={disabled || isLoading}
      {...props}
    >
      {isLoading ? <Loader2 className="w-4 h-4 animate-spin text-current" /> : icon}
      {children}
    </button>
  );
};
