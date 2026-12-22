import React from 'react';
import { clsx } from 'clsx';
import { TrendingUp, TrendingDown } from 'lucide-react';

export interface StatCardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  icon: React.ReactNode;
  iconBg?: string;
  trend?: {
    value: number;
    isPositive: boolean;
    label?: string;
  };
  onClick?: () => void;
  className?: string;
}

export const StatCard: React.FC<StatCardProps> = ({
  title,
  value,
  subtitle,
  icon,
  trend,
  onClick,
  className,
}) => {
  return (
    <div
      onClick={onClick}
      className={clsx(
        'rounded-md bg-white dark:bg-[#0D1526] p-4 sm:p-5 relative overflow-hidden transition-colors duration-150 border border-[#D8E0EA] dark:border-[#1E2B44] border-t-2 border-t-[#0F172A] dark:border-t-[#33486B]',
        onClick && 'cursor-pointer hover:bg-[#FAFBFD] dark:hover:bg-[#111B30] hover:border-[#94A3B8]',
        className
      )}
    >
      <div className="flex items-center justify-between gap-2 mb-2.5">
        <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-[0.07em] truncate">
          {title}
        </p>
        <span className="text-slate-400 dark:text-slate-500 shrink-0 [&>svg]:w-4 [&>svg]:h-4">
          {icon}
        </span>
      </div>

      <h3 className="text-2xl font-mono font-semibold text-slate-900 dark:text-white tracking-tight truncate">
        {value}
      </h3>

      {subtitle && (
        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-1">
          {subtitle}
        </p>
      )}

      {trend && (
        <div className="mt-3 pt-2.5 border-t border-[#E8EDF4] dark:border-[#1B263B] flex items-center gap-2 text-[11px] font-medium">
          <span
            className={clsx(
              'inline-flex items-center gap-1 px-1.5 py-0.5 rounded-sm font-mono text-[10px] font-semibold border',
              trend.isPositive
                ? 'text-[#065F46] bg-[#ECFDF5] dark:text-emerald-300 dark:bg-emerald-950/50 border-[#A7F3D0] dark:border-emerald-800/70'
                : 'text-[#991B1B] bg-[#FEF2F2] dark:text-rose-300 dark:bg-rose-950/50 border-[#FECACA] dark:border-rose-800/70'
            )}
          >
            {trend.isPositive ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
            {trend.isPositive ? `+${trend.value}%` : `-${trend.value}%`}
          </span>
          <span className="text-slate-400 truncate">{trend.label || 'vs período anterior'}</span>
        </div>
      )}
    </div>
  );
};
