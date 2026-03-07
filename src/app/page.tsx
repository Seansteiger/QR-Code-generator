'use client';

import { useState } from 'react';
import { LinkIcon, QrCode } from 'lucide-react';
import UrlShortener from '@/components/UrlShortener';
import QrGenerator from '@/components/QrGenerator';

export default function Home() {
  const [activeTab, setActiveTab] = useState<'url' | 'qr'>('url');

  return (
    <main className="min-h-screen py-12 px-4 sm:px-6 lg:px-8 relative z-10 antialiased">
      <div className="max-w-4xl mx-auto space-y-10">

        {/* Header Section */}
        <div className="text-center space-y-4 animate-in fade-in slide-in-from-top-6 duration-700">
          <div className="inline-flex items-center justify-center p-3 rounded-2xl glass mb-2">
            <QrCode className="w-8 h-8 text-blue-400" />
            <LinkIcon className="w-6 h-6 text-indigo-400 -ml-2 translate-y-2 opacity-80" />
          </div>
          <h1 className="text-4xl md:text-5xl font-extrabold tracking-tight">
            Connect & <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-400 to-indigo-500">Share</span>
          </h1>
          <p className="text-slate-400 text-lg max-w-xl mx-auto font-medium">
            The ultimate premium toolkit for cutting long links down to size and generating scannable, customized QR codes instantly.
          </p>
        </div>

        {/* Glass Dashboard */}
        <div className="glass-card overflow-hidden shadow-2xl animate-in zoom-in-95 duration-500 delay-150 fill-mode-both">

          {/* Tabs */}
          <div className="flex border-b border-white/10 bg-black/20 p-2 gap-2">
            <button
              onClick={() => setActiveTab('url')}
              className={`flex-1 py-3 px-4 rounded-xl flex items-center justify-center gap-2 font-semibold transition-all duration-300 ${activeTab === 'url'
                ? 'bg-blue-500/20 text-blue-300 shadow-inner'
                : 'text-slate-400 hover:text-slate-200 hover:bg-white/5'
                }`}
            >
              <LinkIcon className="w-4 h-4" />
              URL Shortener
            </button>
            <button
              onClick={() => setActiveTab('qr')}
              className={`flex-1 py-3 px-4 rounded-xl flex items-center justify-center gap-2 font-semibold transition-all duration-300 ${activeTab === 'qr'
                ? 'bg-purple-500/20 text-purple-300 shadow-inner'
                : 'text-slate-400 hover:text-slate-200 hover:bg-white/5'
                }`}
            >
              <QrCode className="w-4 h-4" />
              QR Generator
            </button>
          </div>

          {/* Active Content Body */}
          <div className="p-6 sm:p-8 md:p-10 relative">
            {activeTab === 'url' ? (
              <div className="animate-in fade-in slide-in-from-left-4 duration-300">
                <UrlShortener />
              </div>
            ) : (
              <div className="animate-in fade-in slide-in-from-right-4 duration-300">
                <QrGenerator />
              </div>
            )}
          </div>

        </div>

        <div className="text-center text-sm text-slate-500 mt-10">
          &copy; {new Date().getFullYear()} Premium Link Tools. Built with Next.js + Tailwind.
        </div>

      </div>
    </main>
  );
}
