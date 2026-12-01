'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  Download,
  ExternalLink,
  Link2,
  Lock,
  QrCode,
  Trash2,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import {
  CardSpotlight,
  ShimmerButton,
  ToastBanner,
} from '@/components/ui/InsporaPrimitives';

interface ShortLinkItem {
  slug: string;
  shortUrl: string;
  originalUrl: string;
  createdAt: string;
  hasPassword?: boolean;
}

interface ToastState {
  message: string;
  tone: 'neutral' | 'success' | 'error';
}

const STORAGE_KEY = 'genqr-recent-links';
const MAX_RECENT_LINKS = 10;

function readStoredLinks(): ShortLinkItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is ShortLinkItem =>
          typeof item === 'object' &&
          item !== null &&
          typeof (item as ShortLinkItem).slug === 'string' &&
          typeof (item as ShortLinkItem).shortUrl === 'string' &&
          typeof (item as ShortLinkItem).originalUrl === 'string' &&
          typeof (item as ShortLinkItem).createdAt === 'string'
      )
      .slice(0, MAX_RECENT_LINKS);
  } catch {
    return [];
  }
}

function persistLinks(links: ShortLinkItem[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(links.slice(0, MAX_RECENT_LINKS)));
  } catch {
    // Ignore storage errors in restricted contexts
  }
}

export default function UrlShortener() {
  const [url, setUrl] = useState('');
  const [customSlug, setCustomSlug] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');

  const [host, setHost] = useState('genqr.app');
  const [recentLinks, setRecentLinks] = useState<ShortLinkItem[]>([]);
  const [activeResult, setActiveResult] = useState<ShortLinkItem | null>(null);
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);
  const [copiedQr, setCopiedQr] = useState(false);

  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const qrWrapperRef = useRef<HTMLDivElement>(null);

  const showToast = useCallback(
    (message: string, tone: ToastState['tone'] = 'neutral') => {
      setToast({ message, tone });
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      toastTimerRef.current = setTimeout(() => {
        setToast(null);
      }, 3200);
    },
    []
  );

  useEffect(() => {
    setHost(window.location.host);
    const stored = readStoredLinks();
    if (stored.length > 0) {
      setRecentLinks(stored);
      setActiveResult(stored[0]);
    }
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedUrl = url.trim();
    if (!trimmedUrl) return;

    const normalizedUrl = /^https?:\/\//i.test(trimmedUrl)
      ? trimmedUrl
      : `https://${trimmedUrl}`;

    setIsLoading(true);
    setError('');

    try {
      const res = await fetch('/api/shorten', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url: normalizedUrl,
          customSlug: customSlug.trim() || undefined,
          password: password.trim() || undefined,
        }),
      });

      const data: {
        entry?: { slug: string; originalUrl: string; createdAt: string };
        error?: string;
      } = await res.json();

      if (!res.ok || !data.entry) {
        throw new Error(data.error || 'Could not create short link.');
      }

      const shortUrl = `${window.location.origin}/${data.entry.slug}`;
      const newItem: ShortLinkItem = {
        slug: data.entry.slug,
        shortUrl,
        originalUrl: data.entry.originalUrl,
        createdAt: data.entry.createdAt,
        hasPassword: Boolean(password.trim()),
      };

      const nextLinks = [
        newItem,
        ...recentLinks.filter((item) => item.slug !== newItem.slug),
      ].slice(0, MAX_RECENT_LINKS);

      setRecentLinks(nextLinks);
      persistLinks(nextLinks);
      setActiveResult(newItem);

      setUrl('');
      setCustomSlug('');
      setPassword('');
      showToast('Short link created.', 'success');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Something went wrong.';
      setError(message);
      showToast(message, 'error');
    } finally {
      setIsLoading(false);
    }
  };

  const handleCopyUrl = async (item: ShortLinkItem) => {
    try {
      await navigator.clipboard.writeText(item.shortUrl);
      setCopiedSlug(item.slug);
      showToast('Link copied to clipboard.', 'success');
      setTimeout(() => {
        setCopiedSlug((prev) => (prev === item.slug ? null : prev));
      }, 2000);
    } catch {
      showToast('Could not copy link.', 'error');
    }
  };

  const handleRemoveRecent = (slug: string) => {
    const next = recentLinks.filter((item) => item.slug !== slug);
    setRecentLinks(next);
    persistLinks(next);
    if (activeResult?.slug === slug) {
      setActiveResult(next[0] ?? null);
    }
    showToast('Removed from recent links.', 'neutral');
  };

  const renderSvgToPngBlob = async (): Promise<Blob> => {
    const svgEl = qrWrapperRef.current?.querySelector('svg');
    if (!svgEl) throw new Error('QR preview is not ready.');

    const serializer = new XMLSerializer();
    const svgString = serializer.serializeToString(svgEl);
    const svgBlob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
    const objectUrl = URL.createObjectURL(svgBlob);

    try {
      const img = new Image();
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('Failed to render QR image.'));
        img.src = objectUrl;
      });

      const size = 1024;
      const padding = 64;
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas is unavailable.');

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, size, size);
      ctx.drawImage(img, padding, padding, size - padding * 2, size - padding * 2);

      return await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob((blob) => {
          if (blob) resolve(blob);
          else reject(new Error('Failed to create PNG image.'));
        }, 'image/png');
      });
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  };

  const handleCopyQrImage = async () => {
    try {
      const blob = await renderSvgToPngBlob();
      if (typeof ClipboardItem === 'undefined' || !navigator.clipboard?.write) {
        throw new Error('Image clipboard is not supported in this browser.');
      }
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      setCopiedQr(true);
      showToast('QR image copied to clipboard.', 'success');
      setTimeout(() => setCopiedQr(false), 2000);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to copy QR image.';
      showToast(message, 'error');
    }
  };

  const handleDownloadQrPng = async () => {
    if (!activeResult) return;
    try {
      const blob = await renderSvgToPngBlob();
      const urlObj = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = urlObj;
      a.download = `genqr-${activeResult.slug}.png`;
      a.click();
      URL.revokeObjectURL(urlObj);
      showToast('Downloaded QR PNG.', 'success');
    } catch {
      showToast('Failed to download PNG.', 'error');
    }
  };

  const handleDownloadQrSvg = () => {
    if (!activeResult) return;
    const svgEl = qrWrapperRef.current?.querySelector('svg');
    if (!svgEl) {
      showToast('QR preview is not ready.', 'error');
      return;
    }
    const serializer = new XMLSerializer();
    const svgString = serializer.serializeToString(svgEl);
    const blob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
    const urlObj = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = urlObj;
    a.download = `genqr-${activeResult.slug}.svg`;
    a.click();
    URL.revokeObjectURL(urlObj);
    showToast('Downloaded QR SVG.', 'success');
  };

  const inputClass =
    'w-full rounded-xl border border-black/[0.08] dark:border-white/[0.1] bg-[#fafafa] dark:bg-[#09090b] px-3.5 py-2.5 text-sm text-[#18181b] dark:text-[#fafafa] placeholder:text-[#71717a] dark:placeholder:text-[#a1a1aa] focus:outline-none focus:ring-2 focus:ring-zinc-900/15 dark:focus:ring-white/20 transition-[box-shadow,border-color] duration-150';

  const labelClass =
    'block text-xs font-medium text-[#71717a] dark:text-[#a1a1aa] mb-1.5';

  return (
    <div className="space-y-4">
      <ToastBanner
        message={toast?.message ?? null}
        tone={toast?.tone}
        onDismiss={() => setToast(null)}
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
        {/* Left: Create Short Link (7 cols) */}
        <section className="lg:col-span-7 rounded-[20px] border border-black/[0.06] dark:border-white/[0.08] bg-white dark:bg-[#111114] p-5 sm:p-6">
          <div className="pb-5 border-b border-black/[0.06] dark:border-white/[0.08]">
            <h1 className="text-base font-semibold tracking-tight text-[#18181b] dark:text-[#fafafa]">
              Shorten a link
            </h1>
          </div>

          <form onSubmit={handleSubmit} className="pt-5 space-y-4">
            <div>
              <label htmlFor="shorten-url" className={labelClass}>
                Long link
              </label>
              <div className="relative">
                <Link2 className="w-4 h-4 text-[#71717a] dark:text-[#a1a1aa] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="shorten-url"
                  type="text"
                  required
                  placeholder="https://example.com/long/path"
                  className={`${inputClass} pl-10`}
                  value={url}
                  onChange={(e) => {
                    setUrl(e.target.value);
                    if (error) setError('');
                  }}
                />
              </div>
            </div>

            <div>
              <label htmlFor="custom-alias" className={labelClass}>
                Custom ending (optional)
              </label>
              <div className="flex items-stretch rounded-xl border border-black/[0.08] dark:border-white/[0.1] bg-[#fafafa] dark:bg-[#09090b] overflow-hidden focus-within:ring-2 focus-within:ring-zinc-900/15 dark:focus-within:ring-white/20 transition-[box-shadow,border-color] duration-150">
                <span className="px-3.5 py-2.5 text-xs font-mono text-[#71717a] dark:text-[#a1a1aa] bg-black/[0.03] dark:bg-white/[0.04] border-r border-black/[0.06] dark:border-white/[0.08] flex items-center shrink-0">
                  {host}/
                </span>
                <input
                  id="custom-alias"
                  type="text"
                  placeholder="my-link"
                  className="w-full bg-transparent px-3.5 py-2.5 text-sm text-[#18181b] dark:text-[#fafafa] placeholder:text-[#71717a] dark:placeholder:text-[#a1a1aa] focus:outline-none"
                  value={customSlug}
                  onChange={(e) => {
                    setCustomSlug(e.target.value);
                    if (error) setError('');
                  }}
                />
              </div>
            </div>

            <div>
              <label htmlFor="link-password" className={labelClass}>
                Password (optional)
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#71717a] dark:text-[#a1a1aa] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="link-password"
                  type="password"
                  placeholder="Require a password to open"
                  className={`${inputClass} pl-10`}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>
            </div>

            {error && (
              <div className="rounded-xl border border-red-500/30 bg-red-500/[0.06] px-3.5 py-2.5 flex items-center gap-2 text-xs text-red-600 dark:text-red-400">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div className="pt-2">
              <ShimmerButton
                type="submit"
                disabled={isLoading || !url.trim()}
                className="w-full justify-center"
              >
                {isLoading ? 'Creating link...' : 'Shorten link'}
              </ShimmerButton>
            </div>
          </form>
        </section>

        {/* Right: Active Result + Recent Links (5 cols) */}
        <aside className="lg:col-span-5 space-y-5">
          {activeResult ? (
            <CardSpotlight className="p-5 sm:p-6 bg-white dark:bg-[#111114] space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  {activeResult.hasPassword && (
                    <div className="mb-1 inline-flex items-center gap-1 text-[11px] font-medium text-[#71717a] dark:text-[#a1a1aa]">
                      <Lock className="w-3 h-3" />
                      <span>Protected</span>
                    </div>
                  )}
                  <a
                    href={activeResult.shortUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#18181b] dark:text-[#fafafa] hover:underline max-w-full"
                  >
                    <span className="truncate">{activeResult.shortUrl}</span>
                    <ExternalLink className="w-3.5 h-3.5 shrink-0 text-[#71717a] dark:text-[#a1a1aa]" />
                  </a>
                  <p className="text-xs text-[#71717a] dark:text-[#a1a1aa] truncate mt-0.5">
                    {activeResult.originalUrl}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => handleCopyUrl(activeResult)}
                  className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-black/[0.08] dark:border-white/[0.1] bg-[#fafafa] hover:bg-black/[0.04] dark:bg-[#09090b] dark:hover:bg-white/[0.06] text-xs font-medium text-[#18181b] dark:text-[#fafafa] active:scale-[0.98] transition-[transform,background-color] duration-150 cursor-pointer"
                >
                  {copiedSlug === activeResult.slug ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  {copiedSlug === activeResult.slug ? 'Copied' : 'Copy'}
                </button>
              </div>

              <div className="pt-4 border-t border-black/[0.06] dark:border-white/[0.08] flex flex-col sm:flex-row items-center gap-4">
                <div
                  ref={qrWrapperRef}
                  className="p-3 rounded-xl bg-white border border-black/[0.06] shrink-0"
                >
                  <QRCodeSVG
                    value={activeResult.shortUrl}
                    size={112}
                    level="M"
                    bgColor="#ffffff"
                    fgColor="#18181b"
                  />
                </div>

                <div className="w-full space-y-2">
                  <button
                    type="button"
                    onClick={handleCopyQrImage}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-black/[0.08] dark:border-white/[0.1] bg-[#fafafa] hover:bg-black/[0.04] dark:bg-[#09090b] dark:hover:bg-white/[0.06] text-xs font-medium text-[#18181b] dark:text-[#fafafa] active:scale-[0.98] transition-[transform,background-color] duration-150 cursor-pointer"
                  >
                    {copiedQr ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    {copiedQr ? 'Copied QR' : 'Copy QR'}
                  </button>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={handleDownloadQrPng}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-black/[0.08] dark:border-white/[0.1] bg-[#fafafa] hover:bg-black/[0.04] dark:bg-[#09090b] dark:hover:bg-white/[0.06] text-xs font-medium text-[#18181b] dark:text-[#fafafa] active:scale-[0.98] transition-[transform,background-color] duration-150 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Download PNG
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadQrSvg}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-black/[0.08] dark:border-white/[0.1] bg-[#fafafa] hover:bg-black/[0.04] dark:bg-[#09090b] dark:hover:bg-white/[0.06] text-xs font-medium text-[#18181b] dark:text-[#fafafa] active:scale-[0.98] transition-[transform,background-color] duration-150 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Download SVG
                    </button>
                  </div>
                </div>
              </div>
            </CardSpotlight>
          ) : (
            <div className="rounded-[20px] border border-black/[0.06] dark:border-white/[0.08] bg-white dark:bg-[#111114] p-6 text-center">
              <QrCode className="w-5 h-5 text-[#71717a] dark:text-[#a1a1aa] mx-auto mb-2" />
              <p className="text-sm font-medium text-[#18181b] dark:text-[#fafafa]">
                No short link yet
              </p>
              <p className="text-xs text-[#71717a] dark:text-[#a1a1aa] mt-1">
                Create a short link to copy it or download its QR code.
              </p>
            </div>
          )}

          {/* Recent Links */}
          {recentLinks.length > 0 && (
            <section className="rounded-[20px] border border-black/[0.06] dark:border-white/[0.08] bg-white dark:bg-[#111114] overflow-hidden">
              <div className="px-5 py-3.5 border-b border-black/[0.06] dark:border-white/[0.08] flex items-center justify-between">
                <h2 className="text-xs font-semibold text-[#18181b] dark:text-[#fafafa]">
                  Recent links
                </h2>
                <span className="text-xs text-[#71717a] dark:text-[#a1a1aa] tabular-nums">
                  {recentLinks.length} / {MAX_RECENT_LINKS}
                </span>
              </div>

              <ul className="divide-y divide-black/[0.06] dark:divide-white/[0.08]">
                {recentLinks.map((item) => {
                  const isSelected = activeResult?.slug === item.slug;
                  return (
                    <li
                      key={item.slug}
                      className={`px-5 py-3 flex items-center justify-between gap-3 transition-colors duration-150 ${
                        isSelected
                          ? 'bg-black/[0.02] dark:bg-white/[0.03]'
                          : 'hover:bg-black/[0.015] dark:hover:bg-white/[0.02]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setActiveResult(item)}
                        className="min-w-0 flex-1 text-left cursor-pointer"
                      >
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-semibold text-[#18181b] dark:text-[#fafafa] truncate">
                            /{item.slug}
                          </span>
                          {item.hasPassword && (
                            <Lock className="w-3 h-3 text-[#71717a] dark:text-[#a1a1aa] shrink-0" />
                          )}
                        </div>
                        <p className="text-[11px] text-[#71717a] dark:text-[#a1a1aa] truncate mt-0.5">
                          {item.originalUrl}
                        </p>
                      </button>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleCopyUrl(item)}
                          className="p-2 rounded-lg text-[#71717a] hover:text-[#18181b] dark:text-[#a1a1aa] dark:hover:text-[#fafafa] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] active:scale-[0.98] transition-[transform,background-color,color] duration-150 cursor-pointer"
                          aria-label={`Copy ${item.shortUrl}`}
                        >
                          {copiedSlug === item.slug ? (
                            <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveRecent(item.slug)}
                          className="p-2 rounded-lg text-[#71717a] hover:text-red-600 dark:text-[#a1a1aa] dark:hover:text-red-400 hover:bg-black/[0.04] dark:hover:bg-white/[0.06] active:scale-[0.98] transition-[transform,background-color,color] duration-150 cursor-pointer"
                          aria-label={`Remove ${item.slug}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}
