'use client';

import React, { useRef, useState } from 'react';
import { Sun, Moon, X, CheckCircle2, AlertCircle, Info } from 'lucide-react';

export type HeaderTab = 'qr' | '3d' | 'shorten' | 'analytics';

export function SiteHeader({
  activeTab,
  onTabChange,
  theme,
  onToggleTheme,
}: {
  activeTab: HeaderTab;
  onTabChange: (tab: HeaderTab) => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
}) {
  return (
    <header className="sticky top-0 z-40 w-full border-b border-black/[0.06] dark:border-white/[0.08] bg-white/90 dark:bg-[#09090b]/90 backdrop-blur-md">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 sm:gap-3 h-16">
          {/* Left: Geometric QR monogram + GenQR wordmark */}
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-black/[0.06] dark:border-white/[0.08] bg-[#fafafa] dark:bg-[#111114] text-[#18181b] dark:text-[#fafafa]">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                className="size-4"
                aria-hidden="true"
              >
                <rect x="3" y="3" width="7" height="7" rx="1.5" stroke="currentColor" strokeWidth="1.75" />
                <rect x="5.5" y="5.5" width="2" height="2" rx="0.4" fill="currentColor" />
                <rect x="14" y="3" width="7" height="7" rx="1.5" stroke="currentColor" strokeWidth="1.75" />
                <rect x="16.5" y="5.5" width="2" height="2" rx="0.4" fill="currentColor" />
                <rect x="3" y="14" width="7" height="7" rx="1.5" stroke="currentColor" strokeWidth="1.75" />
                <rect x="5.5" y="16.5" width="2" height="2" rx="0.4" fill="currentColor" />
                <path
                  d="M14 14h3v3h-3zM19 14h2v2h-2zM14 19h2v2h-2zM18 18h3v3h-3z"
                  fill="currentColor"
                />
              </svg>
            </div>
            <span className="truncate text-[15px] font-semibold tracking-[-0.02em] text-[#18181b] dark:text-[#fafafa]">
              GenQR
            </span>
          </div>

          {/* Center: Floating pill switcher */}
          <nav
            aria-label="Mode"
            className="inline-flex max-w-full overflow-x-auto no-scrollbar items-center rounded-full p-1 bg-[#f4f4f5] dark:bg-[#18181b] border border-black/[0.06] dark:border-white/[0.08]"
          >
            <button
              type="button"
              onClick={() => onTabChange('qr')}
              aria-pressed={activeTab === 'qr'}
              className={`px-2.5 sm:px-3.5 py-1.5 rounded-full text-xs sm:text-[13px] font-medium whitespace-nowrap transition-[transform,background-color,color] duration-150 ease-[cubic-bezier(0.2,0.8,0.2,1)] active:scale-[0.98] cursor-pointer ${
                activeTab === 'qr'
                  ? 'bg-white dark:bg-[#27272a] text-[#18181b] dark:text-[#fafafa] shadow-xs'
                  : 'text-[#71717a] dark:text-[#a1a1aa] hover:text-[#18181b] dark:hover:text-[#fafafa]'
              }`}
            >
              QR Code
            </button>
            <button
              type="button"
              onClick={() => onTabChange('3d')}
              aria-pressed={activeTab === '3d'}
              className={`px-2.5 sm:px-3.5 py-1.5 rounded-full text-xs sm:text-[13px] font-medium whitespace-nowrap transition-[transform,background-color,color] duration-150 ease-[cubic-bezier(0.2,0.8,0.2,1)] active:scale-[0.98] cursor-pointer ${
                activeTab === '3d'
                  ? 'bg-white dark:bg-[#27272a] text-[#18181b] dark:text-[#fafafa] shadow-xs'
                  : 'text-[#71717a] dark:text-[#a1a1aa] hover:text-[#18181b] dark:hover:text-[#fafafa]'
              }`}
            >
              3D QR
            </button>
            <button
              type="button"
              onClick={() => onTabChange('shorten')}
              aria-pressed={activeTab === 'shorten'}
              className={`px-2.5 sm:px-3.5 py-1.5 rounded-full text-xs sm:text-[13px] font-medium whitespace-nowrap transition-[transform,background-color,color] duration-150 ease-[cubic-bezier(0.2,0.8,0.2,1)] active:scale-[0.98] cursor-pointer ${
                activeTab === 'shorten'
                  ? 'bg-white dark:bg-[#27272a] text-[#18181b] dark:text-[#fafafa] shadow-xs'
                  : 'text-[#71717a] dark:text-[#a1a1aa] hover:text-[#18181b] dark:hover:text-[#fafafa]'
              }`}
            >
              Short Links
            </button>
            <button
              type="button"
              onClick={() => onTabChange('analytics')}
              aria-pressed={activeTab === 'analytics'}
              className={`px-2.5 sm:px-3.5 py-1.5 rounded-full text-xs sm:text-[13px] font-medium whitespace-nowrap transition-[transform,background-color,color] duration-150 ease-[cubic-bezier(0.2,0.8,0.2,1)] active:scale-[0.98] cursor-pointer ${
                activeTab === 'analytics'
                  ? 'bg-white dark:bg-[#27272a] text-[#18181b] dark:text-[#fafafa] shadow-xs'
                  : 'text-[#71717a] dark:text-[#a1a1aa] hover:text-[#18181b] dark:hover:text-[#fafafa]'
              }`}
            >
              Analytics
            </button>
          </nav>

          {/* Right: Light/Dark mode toggle */}
          <div className="flex items-center justify-end">
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              className="flex size-9 items-center justify-center rounded-xl border border-black/[0.06] dark:border-white/[0.08] bg-[#fafafa] dark:bg-[#111114] text-[#71717a] dark:text-[#a1a1aa] hover:text-[#18181b] dark:hover:text-[#fafafa] hover:bg-[#f4f4f5] dark:hover:bg-[#18181b] transition-[transform,background-color,color] duration-150 ease-[cubic-bezier(0.2,0.8,0.2,1)] active:scale-[0.98] cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="size-4" /> : <Moon className="size-4" />}
            </button>
          </div>
        </div>
      </div>
    </header>
  );
}

export function ShimmerButton({
  children,
  className = '',
  disabled,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      disabled={disabled}
      className={`group relative inline-flex items-center justify-center overflow-hidden rounded-xl bg-[#18181b] dark:bg-white text-white dark:text-[#09090b] px-5 py-2.5 text-sm font-medium border border-black/[0.06] dark:border-white/[0.08] transition-[transform,opacity,background-color] duration-150 ease-[cubic-bezier(0.2,0.8,0.2,1)] active:scale-[0.98] hover:bg-[#27272a] dark:hover:bg-[#f4f4f5] disabled:opacity-50 disabled:cursor-not-allowed disabled:active:scale-100 cursor-pointer ${className}`}
      {...props}
    >
      {!disabled && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]"
        >
          <span className="absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-transparent via-white/15 dark:via-black/10 to-transparent animate-[shimmer-sweep_3.2s_ease-in-out_infinite] motion-reduce:hidden" />
        </span>
      )}
      <span className="relative z-10 inline-flex items-center justify-center gap-2">
        {children}
      </span>
    </button>
  );
}

export function CardSpotlight({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const cardRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const [opacity, setOpacity] = useState(0);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    setPos({ x: e.clientX - rect.left, y: e.clientY - rect.top });
  };

  return (
    <div
      ref={cardRef}
      onMouseMove={handleMouseMove}
      onMouseEnter={() => setOpacity(1)}
      onMouseLeave={() => setOpacity(0)}
      className={`relative overflow-hidden rounded-[20px] border border-black/[0.06] dark:border-white/[0.08] bg-[#fafafa] dark:bg-[#111114] ${className}`}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-10 rounded-[inherit] transition-opacity duration-200 ease-[cubic-bezier(0.2,0.8,0.2,1)]"
        style={{
          opacity,
          background: `radial-gradient(520px circle at ${pos.x}px ${pos.y}px, rgba(161, 161, 170, 0.08), transparent 45%)`,
        }}
      />
      {children}
    </div>
  );
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  className = '',
}: {
  options: { value: T; label: string; icon?: React.ReactNode }[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
}) {
  return (
    <div
      role="tablist"
      className={`inline-flex items-center rounded-xl p-1 bg-black/[0.04] dark:bg-white/[0.05] border border-black/[0.04] dark:border-white/[0.06] ${className}`}
    >
      {options.map((option) => {
        const isActive = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => onChange(option.value)}
            className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium tabular-nums whitespace-nowrap transition-[transform,background-color,color] duration-150 ease-[cubic-bezier(0.2,0.8,0.2,1)] active:scale-[0.98] cursor-pointer ${
              isActive
                ? 'bg-white dark:bg-[#1f1f23] shadow-xs text-[#18181b] dark:text-white'
                : 'text-[#71717a] dark:text-[#a1a1aa] hover:text-[#18181b] dark:hover:text-[#fafafa]'
            }`}
          >
            {option.icon}
            <span>{option.label}</span>
          </button>
        );
      })}
    </div>
  );
}

export function ToastBanner({
  message,
  tone = 'neutral',
  onDismiss,
}: {
  message: string | null;
  tone?: 'neutral' | 'success' | 'error';
  onDismiss?: () => void;
}) {
  if (!message) return null;

  const toneClasses = {
    neutral:
      'bg-[#fafafa] dark:bg-[#111114] border-black/[0.08] dark:border-white/[0.1] text-[#18181b] dark:text-[#fafafa]',
    success:
      'bg-emerald-500/[0.08] border-emerald-600/20 dark:border-emerald-500/25 text-emerald-700 dark:text-emerald-400',
    error:
      'bg-red-500/[0.08] border-red-500/20 dark:border-red-500/25 text-red-700 dark:text-red-400',
  }[tone];

  const Icon =
    tone === 'success' ? CheckCircle2 : tone === 'error' ? AlertCircle : Info;

  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-xs font-medium animate-[auth-shell-in_160ms_cubic-bezier(0.2,0.8,0.2,1)] ${toneClasses}`}
    >
      <div className="flex items-center gap-2 min-w-0">
        <Icon className="size-4 shrink-0" />
        <span className="truncate">{message}</span>
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss message"
          className="shrink-0 rounded-md p-0.5 opacity-70 hover:opacity-100 active:scale-[0.98] transition-[transform,opacity] duration-150 cursor-pointer"
        >
          <X className="size-3.5" />
        </button>
      )}
    </div>
  );
}
