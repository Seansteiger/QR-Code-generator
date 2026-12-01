'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import dynamic from 'next/dynamic';
import { SiteHeader } from '@/components/ui/InsporaPrimitives';
import QrGenerator from '@/components/QrGenerator';
import UrlShortener from '@/components/UrlShortener';
import AnalyticsDashboard from '@/components/AnalyticsDashboard';

const VoxelQrStudio = dynamic(() => import('@/components/VoxelQrStudio'), {
  ssr: false,
  loading: () => (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <div className="lg:col-span-7 rounded-[20px] border border-black/[0.06] dark:border-white/[0.08] bg-[#fafafa] dark:bg-[#111114] h-[540px] flex items-center justify-center">
        <div className="flex flex-col items-center gap-3 text-xs text-[#71717a] dark:text-[#a1a1aa]">
          <div className="size-6 rounded-full border-2 border-black/15 dark:border-white/15 border-t-[#18181b] dark:border-t-white animate-spin" />
          <span>Loading 3D studio...</span>
        </div>
      </div>
      <div className="lg:col-span-5 rounded-[20px] border border-black/[0.06] dark:border-white/[0.08] bg-[#fafafa] dark:bg-[#111114] h-[540px] animate-pulse" />
    </div>
  ),
});

type ActiveTab = 'qr' | '3d' | 'shorten' | 'analytics';
type Theme = 'light' | 'dark';

const THEME_STORAGE_KEY = 'genqr-theme';
const THEME_EVENT = 'genqr-theme-change';

function getClientThemeSnapshot(): Theme {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'light' || saved === 'dark') return saved;
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

function getServerThemeSnapshot(): Theme {
  return 'light';
}

function subscribeToTheme(callback: () => void): () => void {
  const media = window.matchMedia('(prefers-color-scheme: dark)');
  const onMediaChange = () => callback();
  const onStorage = (e: StorageEvent) => {
    if (e.key === THEME_STORAGE_KEY) callback();
  };
  const onCustom = () => callback();

  media.addEventListener('change', onMediaChange);
  window.addEventListener('storage', onStorage);
  window.addEventListener(THEME_EVENT, onCustom);

  return () => {
    media.removeEventListener('change', onMediaChange);
    window.removeEventListener('storage', onStorage);
    window.removeEventListener(THEME_EVENT, onCustom);
  };
}

export default function Home() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('qr');
  const theme = useSyncExternalStore(
    subscribeToTheme,
    getClientThemeSnapshot,
    getServerThemeSnapshot
  );

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  const handleToggleTheme = () => {
    const next: Theme = theme === 'dark' ? 'light' : 'dark';
    try {
      localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // Ignore storage errors in restricted contexts
    }
    window.dispatchEvent(new Event(THEME_EVENT));
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#fafafa] text-[#18181b] dark:bg-[#09090b] dark:text-[#fafafa] transition-colors duration-150">
      <SiteHeader
        activeTab={activeTab}
        onTabChange={setActiveTab}
        theme={theme}
        onToggleTheme={handleToggleTheme}
      />

      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-8">
        {activeTab === 'qr' && <QrGenerator />}
        {activeTab === '3d' && <VoxelQrStudio />}
        {activeTab === 'shorten' && <UrlShortener />}
        {activeTab === 'analytics' && <AnalyticsDashboard />}
      </main>

      <footer className="border-t border-black/[0.06] dark:border-white/[0.08]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between text-xs text-[#71717a] dark:text-[#a1a1aa]">
          <span className="font-medium text-[#18181b] dark:text-[#fafafa]">GenQR</span>
          <span className="tabular-nums">&copy; {new Date().getFullYear()}</span>
        </div>
      </footer>
    </div>
  );
}
