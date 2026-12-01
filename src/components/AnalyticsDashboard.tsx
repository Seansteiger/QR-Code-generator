'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  Check,
  Copy,
  Database,
  ExternalLink,
  Globe,
  Lock,
  Pause,
  Play,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import {
  CardSpotlight,
  SegmentedControl,
  ToastBanner,
} from '@/components/ui/InsporaPrimitives';

export interface LinkSummary {
  slug: string;
  originalUrl: string;
  shortUrl: string;
  label?: string;
  tags?: string[];
  source?: string;
  createdAt: string;
  expiresAt?: string;
  isActive: boolean;
  hasPassword: boolean;
  hasBeenUsed: boolean;
  clicks: number;
  uniqueClicks: number;
  firstScannedAt?: string | null;
  lastScannedAt?: string | null;
}

interface LinksSummaryStats {
  totalLinks: number;
  usedLinks: number;
  unusedLinks: number;
  totalScans: number;
  uniqueScans: number;
}

interface LinksListResponse {
  ok: boolean;
  storageMode: 'redis' | 'file';
  summary: LinksSummaryStats;
  links: LinkSummary[];
  error?: string;
}

interface BreakdownEntry {
  name: string;
  count: number;
}

interface DailyScanEntry {
  date: string;
  scans: number;
  unique: number;
}

interface RecentScanEntry {
  id: string;
  timestamp: string;
  device: string;
  os: string;
  browser: string;
  country: string;
  city: string;
  referrer: string;
  isUnique: boolean;
}

interface LinkAnalyticsDetail {
  dailyScans: DailyScanEntry[];
  devices: BreakdownEntry[];
  operatingSystems: BreakdownEntry[];
  browsers: BreakdownEntry[];
  countries: BreakdownEntry[];
  referrers: BreakdownEntry[];
  recentScans: RecentScanEntry[];
}

interface LinkDetailResponse {
  ok: boolean;
  link: LinkSummary;
  analytics: LinkAnalyticsDetail;
  error?: string;
}

type FilterTab = 'all' | 'scanned' | 'unscanned' | 'paused';

interface ToastState {
  message: string;
  tone: 'neutral' | 'success' | 'error';
}

const EMPTY_SUMMARY: LinksSummaryStats = {
  totalLinks: 0,
  usedLinks: 0,
  unusedLinks: 0,
  totalScans: 0,
  uniqueScans: 0,
};

function resolveShortUrl(link: Pick<LinkSummary, 'slug' | 'shortUrl'>): string {
  if (link.shortUrl && /^https?:\/\//i.test(link.shortUrl)) {
    return link.shortUrl;
  }
  const path = link.shortUrl?.startsWith('/')
    ? link.shortUrl
    : `/${link.slug}`;
  if (typeof window !== 'undefined') {
    return `${window.location.origin}${path}`;
  }
  return path;
}

function formatSourceLabel(source?: string): string | null {
  if (!source) return null;
  switch (source) {
    case 'qr':
      return 'QR';
    case '3d-qr':
      return '3D QR';
    case 'shorten':
      return 'Short link';
    default:
      return source;
  }
}

function formatDateTime(value?: string | null): string {
  if (!value) return 'Not scanned yet';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Not scanned yet';
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

function formatShortDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
  }).format(date);
}

function formatRelativeTime(value?: string | null): string {
  if (!value) return 'Not scanned yet';
  const date = new Date(value);
  const ts = date.getTime();
  if (Number.isNaN(ts)) return 'Not scanned yet';

  const diffSeconds = Math.round((Date.now() - ts) / 1000);
  if (diffSeconds < 60) return 'Just now';
  const diffMinutes = Math.round(diffSeconds / 60);
  if (diffMinutes < 60) return `${diffMinutes}m ago`;
  const diffHours = Math.round(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.round(diffHours / 24);
  if (diffDays < 30) return `${diffDays}d ago`;
  return formatShortDate(value);
}

function BreakdownCard({
  title,
  items,
}: {
  title: string;
  items: BreakdownEntry[];
}) {
  const maxCount = useMemo(
    () => items.reduce((max, item) => Math.max(max, item.count), 0),
    [items]
  );

  return (
    <div className="rounded-xl border border-black/[0.06] dark:border-white/[0.08] bg-white dark:bg-[#18181b]/60 p-4 space-y-3">
      <h3 className="text-xs font-medium text-[#18181b] dark:text-[#fafafa]">
        {title}
      </h3>
      {items.length === 0 ? (
        <p className="text-xs text-[#71717a] dark:text-[#a1a1aa]">
          No scans recorded yet
        </p>
      ) : (
        <div className="space-y-2.5">
          {items.slice(0, 6).map((item) => {
            const pct = maxCount > 0 ? Math.max(4, Math.round((item.count / maxCount) * 100)) : 0;
            return (
              <div key={item.name} className="space-y-1">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="truncate text-[#18181b] dark:text-[#fafafa]">
                    {item.name || 'Unknown'}
                  </span>
                  <span className="shrink-0 font-mono text-[11px] tabular-nums text-[#71717a] dark:text-[#a1a1aa]">
                    {item.count.toLocaleString()}
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-black/[0.05] dark:bg-white/[0.07] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#18181b] dark:bg-[#fafafa] transition-[width] duration-200 ease-[cubic-bezier(0.2,0.8,0.2,1)]"
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function AnalyticsDashboard() {
  const [filter, setFilter] = useState<FilterTab>('all');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');

  const [storageMode, setStorageMode] = useState<'redis' | 'file' | null>(null);
  const [summary, setSummary] = useState<LinksSummaryStats>(EMPTY_SUMMARY);
  const [links, setLinks] = useState<LinkSummary[]>([]);
  const [isLoadingList, setIsLoadingList] = useState(true);
  const [listError, setListError] = useState('');

  const [selectedSlug, setSelectedSlug] = useState<string | null>(null);
  const [detail, setDetail] = useState<LinkDetailResponse | null>(null);
  const [isLoadingDetail, setIsLoadingDetail] = useState(false);
  const [detailError, setDetailError] = useState('');
  const [hoveredDay, setHoveredDay] = useState<DailyScanEntry | null>(null);

  // Destination & label inline editor
  const [editUrl, setEditUrl] = useState('');
  const [editLabel, setEditLabel] = useState('');
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [isTogglingActive, setIsTogglingActive] = useState(false);

  // Delete confirmation
  const [confirmDeleteSlug, setConfirmDeleteSlug] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Clipboard state
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);

  // Toast feedback
  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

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
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  // Debounce search query
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(searchInput.trim());
    }, 200);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const fetchLinks = useCallback(
    async (keepSelection = true) => {
      setIsLoadingList(true);
      setListError('');

      try {
        const params = new URLSearchParams();
        if (debouncedQuery) params.set('q', debouncedQuery);
        if (filter === 'scanned') params.set('used', 'true');
        if (filter === 'unscanned') params.set('used', 'false');
        if (filter === 'paused') params.set('status', 'paused');

        const qs = params.toString();
        const res = await fetch(`/api/links${qs ? `?${qs}` : ''}`, {
          cache: 'no-store',
        });
        const data: LinksListResponse = await res.json();

        if (!res.ok || !data.ok) {
          throw new Error(data.error || 'Could not load tracked links.');
        }

        setStorageMode(data.storageMode);
        setSummary(data.summary ?? EMPTY_SUMMARY);
        setLinks(data.links ?? []);

        setSelectedSlug((prev) => {
          const nextLinks = data.links ?? [];
          if (keepSelection && prev && nextLinks.some((item) => item.slug === prev)) {
            return prev;
          }
          return nextLinks[0]?.slug ?? null;
        });
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'Could not load tracked links.';
        setListError(message);
      } finally {
        setIsLoadingList(false);
      }
    },
    [debouncedQuery, filter]
  );

  const fetchDetail = useCallback(async (slug: string) => {
    setIsLoadingDetail(true);
    setDetailError('');
    setHoveredDay(null);
    setConfirmDeleteSlug(null);

    try {
      const res = await fetch(`/api/links/${encodeURIComponent(slug)}`, {
        cache: 'no-store',
      });
      const data: LinkDetailResponse = await res.json();

      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'Could not load link analytics.');
      }

      setDetail(data);
      setEditUrl(data.link.originalUrl);
      setEditLabel(data.link.label ?? '');
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Could not load link analytics.';
      setDetailError(message);
      setDetail(null);
    } finally {
      setIsLoadingDetail(false);
    }
  }, []);

  useEffect(() => {
    fetchLinks(true);
  }, [fetchLinks]);

  useEffect(() => {
    if (!selectedSlug) {
      setDetail(null);
      return;
    }
    fetchDetail(selectedSlug);
  }, [selectedSlug, fetchDetail]);

  const handleRefresh = async () => {
    await fetchLinks(true);
    if (selectedSlug) {
      await fetchDetail(selectedSlug);
    }
    showToast('Analytics refreshed.', 'neutral');
  };

  const handleCopyShortUrl = async (link: LinkSummary) => {
    const fullUrl = resolveShortUrl(link);
    try {
      await navigator.clipboard.writeText(fullUrl);
      setCopiedSlug(link.slug);
      showToast('Short link copied.', 'success');
      setTimeout(() => {
        setCopiedSlug((prev) => (prev === link.slug ? null : prev));
      }, 1800);
    } catch {
      showToast('Could not copy link.', 'error');
    }
  };

  const handleSaveDestination = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail) return;

    const trimmedUrl = editUrl.trim();
    if (!trimmedUrl) {
      showToast('Enter a destination URL.', 'error');
      return;
    }

    const normalizedUrl = /^https?:\/\//i.test(trimmedUrl)
      ? trimmedUrl
      : `https://${trimmedUrl}`;

    try {
      new URL(normalizedUrl);
    } catch {
      showToast('Enter a valid http or https URL.', 'error');
      return;
    }

    setIsSavingEdit(true);
    try {
      const res = await fetch(`/api/links/${encodeURIComponent(detail.link.slug)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          originalUrl: normalizedUrl,
          label: editLabel.trim(),
        }),
      });
      const data: { ok?: boolean; link?: LinkSummary; error?: string } =
        await res.json();

      if (!res.ok || !data.ok || !data.link) {
        throw new Error(data.error || 'Could not update destination.');
      }

      const updatedLink = data.link;
      setEditUrl(updatedLink.originalUrl);
      setEditLabel(updatedLink.label ?? '');
      setDetail((prev) => (prev ? { ...prev, link: updatedLink } : prev));
      setLinks((prev) =>
        prev.map((item) => (item.slug === updatedLink.slug ? updatedLink : item))
      );
      showToast('Destination updated.', 'success');
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Could not update destination.';
      showToast(message, 'error');
    } finally {
      setIsSavingEdit(false);
    }
  };

  const handleToggleActive = async () => {
    if (!detail) return;
    const nextActive = !detail.link.isActive;
    setIsTogglingActive(true);

    try {
      const res = await fetch(`/api/links/${encodeURIComponent(detail.link.slug)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isActive: nextActive }),
      });
      const data: { ok?: boolean; link?: LinkSummary; error?: string } =
        await res.json();

      if (!res.ok || !data.ok || !data.link) {
        throw new Error(data.error || 'Could not update link status.');
      }

      const updatedLink = data.link;
      setDetail((prev) => (prev ? { ...prev, link: updatedLink } : prev));
      setLinks((prev) =>
        prev.map((item) => (item.slug === updatedLink.slug ? updatedLink : item))
      );
      showToast(
        updatedLink.isActive ? 'Link resumed.' : 'Link paused.',
        'success'
      );
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Could not update link status.';
      showToast(message, 'error');
    } finally {
      setIsTogglingActive(false);
    }
  };

  const handleDeleteLink = async (slug: string) => {
    setIsDeleting(true);
    try {
      const res = await fetch(`/api/links/${encodeURIComponent(slug)}`, {
        method: 'DELETE',
      });
      const data: { ok?: boolean; deleted?: boolean; error?: string } =
        await res.json();

      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'Could not delete link.');
      }

      setConfirmDeleteSlug(null);
      showToast('Link deleted.', 'neutral');
      await fetchLinks(false);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Could not delete link.';
      showToast(message, 'error');
    } finally {
      setIsDeleting(false);
    }
  };

  const dailyScans = useMemo(
    () => detail?.analytics.dailyScans ?? [],
    [detail]
  );
  const maxDailyScans = useMemo(
    () => dailyScans.reduce((max, day) => Math.max(max, day.scans), 0),
    [dailyScans]
  );

  const selectedLinkSummary = useMemo(
    () => links.find((item) => item.slug === selectedSlug) ?? detail?.link ?? null,
    [links, selectedSlug, detail]
  );

  return (
    <div className="space-y-5">
      <ToastBanner
        message={toast?.message ?? null}
        tone={toast?.tone}
        onDismiss={() => setToast(null)}
      />

      {/* Top Controls Bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-lg font-semibold tracking-[-0.02em] text-[#18181b] dark:text-[#fafafa]">
            Analytics
          </h1>
          <p className="text-xs text-[#71717a] dark:text-[#a1a1aa] mt-0.5">
            Track scans, check link status, and redirect printed QR codes anytime.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 sm:flex-initial sm:w-56">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 size-3.5 text-[#71717a] dark:text-[#a1a1aa]" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search label, slug, URL..."
              aria-label="Search tracked codes"
              className="w-full rounded-xl border border-black/[0.08] dark:border-white/[0.1] bg-white dark:bg-[#111114] pl-8 pr-3 py-1.5 text-xs text-[#18181b] dark:text-[#fafafa] placeholder:text-[#71717a] dark:placeholder:text-[#a1a1aa] focus:outline-none focus:ring-2 focus:ring-zinc-900/15 dark:focus:ring-white/20"
            />
          </div>

          <SegmentedControl<FilterTab>
            value={filter}
            onChange={setFilter}
            options={[
              { value: 'all', label: 'All' },
              { value: 'scanned', label: 'Scanned' },
              { value: 'unscanned', label: 'Unscanned' },
              { value: 'paused', label: 'Paused' },
            ]}
          />

          <button
            type="button"
            onClick={handleRefresh}
            disabled={isLoadingList}
            aria-label="Refresh analytics"
            className="inline-flex items-center gap-1.5 rounded-xl border border-black/[0.08] dark:border-white/[0.1] bg-white dark:bg-[#111114] px-3 py-1.5 text-xs font-medium text-[#18181b] dark:text-[#fafafa] hover:bg-[#f4f4f5] dark:hover:bg-[#18181b] disabled:opacity-50 active:scale-[0.98] transition-[transform,background-color] duration-150 cursor-pointer"
          >
            <RefreshCw
              className={`size-3.5 ${isLoadingList ? 'animate-spin' : ''}`}
            />
            <span className="hidden sm:inline">Refresh</span>
          </button>
        </div>
      </div>

      {/* Local file-storage informational note */}
      {storageMode === 'file' && (
        <div className="flex items-center gap-2 rounded-xl border border-black/[0.06] dark:border-white/[0.08] bg-white dark:bg-[#111114] px-3.5 py-2 text-xs text-[#71717a] dark:text-[#a1a1aa]">
          <Database className="size-3.5 shrink-0" />
          <span>
            Using local file storage. Connect Upstash Redis or Vercel KV environment variables for persistent cross-deployment stats on Vercel.
          </span>
        </div>
      )}

      {/* Top 4-Stat Summary Strip */}
      <CardSpotlight className="bg-white dark:bg-[#111114]">
        <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-black/[0.06] dark:divide-white/[0.08]">
          <div className="p-4 sm:p-5">
            <span className="block text-xs font-medium text-[#71717a] dark:text-[#a1a1aa]">
              Total codes
            </span>
            <span className="mt-1.5 block text-2xl font-semibold tracking-tight tabular-nums text-[#18181b] dark:text-[#fafafa]">
              {summary.totalLinks.toLocaleString()}
            </span>
          </div>

          <div className="p-4 sm:p-5 border-l border-black/[0.06] dark:border-white/[0.08] lg:border-l-0">
            <span className="block text-xs font-medium text-[#71717a] dark:text-[#a1a1aa]">
              Used
            </span>
            <span className="mt-1.5 block text-2xl font-semibold tracking-tight tabular-nums text-[#18181b] dark:text-[#fafafa]">
              {summary.usedLinks.toLocaleString()}
            </span>
          </div>

          <div className="p-4 sm:p-5">
            <span className="block text-xs font-medium text-[#71717a] dark:text-[#a1a1aa]">
              Total scans
            </span>
            <span className="mt-1.5 block text-2xl font-semibold tracking-tight tabular-nums text-[#18181b] dark:text-[#fafafa]">
              {summary.totalScans.toLocaleString()}
            </span>
          </div>

          <div className="p-4 sm:p-5 border-l border-black/[0.06] dark:border-white/[0.08] lg:border-l-0">
            <span className="block text-xs font-medium text-[#71717a] dark:text-[#a1a1aa]">
              Unique scans
            </span>
            <span className="mt-1.5 block text-2xl font-semibold tracking-tight tabular-nums text-[#18181b] dark:text-[#fafafa]">
              {summary.uniqueScans.toLocaleString()}
            </span>
          </div>
        </div>
      </CardSpotlight>

      {listError && (
        <div className="rounded-xl border border-red-500/20 bg-red-500/[0.06] px-4 py-3 text-xs text-red-700 dark:text-red-400">
          {listError}
        </div>
      )}

      {/* Asymmetric Split Layout: Left 5 cols (List) / Right 7 cols (Inspector) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left List (5 cols) */}
        <section className="lg:col-span-5 rounded-[20px] border border-black/[0.06] dark:border-white/[0.08] bg-white dark:bg-[#111114] overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-black/[0.06] dark:border-white/[0.08]">
            <span className="text-xs font-medium text-[#18181b] dark:text-[#fafafa]">
              Tracked links
            </span>
            <span className="text-[11px] font-mono tabular-nums text-[#71717a] dark:text-[#a1a1aa]">
              {links.length.toLocaleString()}
            </span>
          </div>

          {isLoadingList && links.length === 0 ? (
            <div className="divide-y divide-black/[0.06] dark:divide-white/[0.08]">
              {[0, 1, 2, 3].map((idx) => (
                <div key={idx} className="p-4 space-y-2 animate-pulse">
                  <div className="h-3.5 w-1/2 rounded bg-black/[0.06] dark:bg-white/[0.08]" />
                  <div className="h-3 w-3/4 rounded bg-black/[0.04] dark:bg-white/[0.05]" />
                </div>
              ))}
            </div>
          ) : links.length === 0 ? (
            <div className="p-8 text-center space-y-2">
              <BarChart3 className="size-5 mx-auto text-[#71717a] dark:text-[#a1a1aa]" />
              <p className="text-xs font-medium text-[#18181b] dark:text-[#fafafa]">
                No tracked links found
              </p>
              <p className="text-xs text-[#71717a] dark:text-[#a1a1aa]">
                Use &ldquo;Track scans&rdquo; when creating a QR code or create a short link to monitor scans here.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-black/[0.06] dark:divide-white/[0.08] max-h-[680px] overflow-y-auto">
              {links.map((item) => {
                const isSelected = item.slug === selectedSlug;
                const sourceText = formatSourceLabel(item.source);
                const isUsed = item.hasBeenUsed || item.clicks > 0;

                return (
                  <button
                    key={item.slug}
                    type="button"
                    onClick={() => setSelectedSlug(item.slug)}
                    className={`w-full text-left px-4 py-3.5 transition-colors duration-150 cursor-pointer flex items-start justify-between gap-3 ${
                      isSelected
                        ? 'bg-black/[0.04] dark:bg-white/[0.06]'
                        : 'hover:bg-black/[0.02] dark:hover:bg-white/[0.03]'
                    }`}
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="truncate text-xs font-medium text-[#18181b] dark:text-[#fafafa]">
                          {item.label?.trim() || `/${item.slug}`}
                        </span>
                        {item.hasPassword && (
                          <Lock
                            className="size-3 shrink-0 text-[#71717a] dark:text-[#a1a1aa]"
                            aria-label="Password protected"
                          />
                        )}
                        {sourceText && (
                          <span className="shrink-0 rounded-md border border-black/[0.06] dark:border-white/[0.08] px-1.5 py-0.5 text-[10px] font-medium text-[#71717a] dark:text-[#a1a1aa]">
                            {sourceText}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2 text-[11px] text-[#71717a] dark:text-[#a1a1aa] min-w-0">
                        <span className="font-mono shrink-0">/{item.slug}</span>
                        <span aria-hidden="true">·</span>
                        <span className="truncate">{item.originalUrl}</span>
                      </div>
                    </div>

                    <div className="shrink-0 flex flex-col items-end gap-1">
                      {!item.isActive ? (
                        <span className="inline-flex items-center rounded-md border border-amber-500/25 bg-amber-500/[0.08] px-1.5 py-0.5 text-[10px] font-medium text-amber-700 dark:text-amber-400">
                          Paused
                        </span>
                      ) : isUsed ? (
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#18181b] dark:text-[#fafafa]">
                          <span className="size-1.5 rounded-full bg-emerald-500" />
                          Used
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#71717a] dark:text-[#a1a1aa]">
                          <span className="size-1.5 rounded-full bg-zinc-400 dark:bg-zinc-600" />
                          Unused
                        </span>
                      )}

                      <div className="flex items-center gap-1.5 text-[11px] tabular-nums text-[#71717a] dark:text-[#a1a1aa]">
                        <span className="font-medium text-[#18181b] dark:text-[#fafafa]">
                          {item.clicks.toLocaleString()}
                        </span>
                        <span>{item.clicks === 1 ? 'scan' : 'scans'}</span>
                        <span aria-hidden="true">·</span>
                        <span>{formatRelativeTime(item.lastScannedAt)}</span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Right Detailed Inspector (7 cols) */}
        <section className="lg:col-span-7">
          <CardSpotlight className="bg-white dark:bg-[#111114] divide-y divide-black/[0.06] dark:divide-white/[0.08]">
            {!selectedSlug ? (
              <div className="p-10 text-center space-y-2">
                <Globe className="size-5 mx-auto text-[#71717a] dark:text-[#a1a1aa]" />
                <p className="text-xs font-medium text-[#18181b] dark:text-[#fafafa]">
                  Select a tracked link
                </p>
                <p className="text-xs text-[#71717a] dark:text-[#a1a1aa]">
                  Choose a code from the list to inspect scans, devices, locations, and edit its destination.
                </p>
              </div>
            ) : isLoadingDetail && !detail ? (
              <div className="p-6 space-y-5 animate-pulse">
                <div className="h-5 w-1/3 rounded bg-black/[0.06] dark:bg-white/[0.08]" />
                <div className="h-24 w-full rounded-xl bg-black/[0.04] dark:bg-white/[0.05]" />
                <div className="h-36 w-full rounded-xl bg-black/[0.04] dark:bg-white/[0.05]" />
              </div>
            ) : detailError && !detail ? (
              <div className="p-6 text-xs text-red-600 dark:text-red-400">
                {detailError}
              </div>
            ) : detail && selectedLinkSummary ? (
              <>
                {/* Inspector Header */}
                <div className="p-5 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-base font-semibold tracking-tight text-[#18181b] dark:text-[#fafafa] truncate">
                          {detail.link.label?.trim() || `/${detail.link.slug}`}
                        </h2>
                        <span className="rounded-md border border-black/[0.06] dark:border-white/[0.08] bg-[#fafafa] dark:bg-[#18181b] px-2 py-0.5 text-[11px] font-mono text-[#71717a] dark:text-[#a1a1aa]">
                          /{detail.link.slug}
                        </span>
                        {!detail.link.isActive ? (
                          <span className="inline-flex items-center rounded-md border border-amber-500/25 bg-amber-500/[0.08] px-2 py-0.5 text-[11px] font-medium text-amber-700 dark:text-amber-400">
                            Paused
                          </span>
                        ) : detail.link.hasBeenUsed || detail.link.clicks > 0 ? (
                          <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-500/25 bg-emerald-500/[0.08] px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                            <span className="size-1.5 rounded-full bg-emerald-500" />
                            Scanned
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 rounded-md border border-black/[0.06] dark:border-white/[0.08] px-2 py-0.5 text-[11px] font-medium text-[#71717a] dark:text-[#a1a1aa]">
                            <span className="size-1.5 rounded-full bg-zinc-400 dark:bg-zinc-600" />
                            Not scanned yet
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#71717a] dark:text-[#a1a1aa]">
                        <span className="font-mono truncate max-w-full">
                          {resolveShortUrl(detail.link)}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCopyShortUrl(detail.link)}
                          className="inline-flex items-center gap-1 rounded-lg border border-black/[0.06] dark:border-white/[0.08] bg-[#fafafa] dark:bg-[#18181b] px-2 py-1 text-[11px] font-medium text-[#18181b] dark:text-[#fafafa] hover:bg-black/[0.04] dark:hover:bg-white/[0.08] active:scale-[0.98] transition-[transform,background-color] duration-150 cursor-pointer"
                        >
                          {copiedSlug === detail.link.slug ? (
                            <Check className="size-3 text-emerald-600 dark:text-emerald-400" />
                          ) : (
                            <Copy className="size-3" />
                          )}
                          <span>{copiedSlug === detail.link.slug ? 'Copied' : 'Copy'}</span>
                        </button>
                        <a
                          href={resolveShortUrl(detail.link)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg border border-black/[0.06] dark:border-white/[0.08] bg-[#fafafa] dark:bg-[#18181b] px-2 py-1 text-[11px] font-medium text-[#71717a] dark:text-[#a1a1aa] hover:text-[#18181b] dark:hover:text-[#fafafa] active:scale-[0.98] transition-[transform,color] duration-150"
                        >
                          <ExternalLink className="size-3" />
                          <span>Open</span>
                        </a>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={handleToggleActive}
                        disabled={isTogglingActive}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-black/[0.08] dark:border-white/[0.1] bg-[#fafafa] dark:bg-[#18181b] px-3 py-1.5 text-xs font-medium text-[#18181b] dark:text-[#fafafa] hover:bg-black/[0.04] dark:hover:bg-white/[0.08] disabled:opacity-50 active:scale-[0.98] transition-[transform,background-color] duration-150 cursor-pointer"
                      >
                        {detail.link.isActive ? (
                          <>
                            <Pause className="size-3.5" />
                            <span>Pause link</span>
                          </>
                        ) : (
                          <>
                            <Play className="size-3.5" />
                            <span>Resume link</span>
                          </>
                        )}
                      </button>

                      {confirmDeleteSlug === detail.link.slug ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleDeleteLink(detail.link.slug)}
                            disabled={isDeleting}
                            className="inline-flex items-center gap-1 rounded-xl border border-red-500/30 bg-red-600 text-white px-3 py-1.5 text-xs font-medium hover:bg-red-700 disabled:opacity-50 active:scale-[0.98] transition-[transform,background-color] duration-150 cursor-pointer"
                          >
                            <span>{isDeleting ? 'Deleting...' : 'Confirm'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteSlug(null)}
                            className="rounded-xl border border-black/[0.08] dark:border-white/[0.1] px-2.5 py-1.5 text-xs font-medium text-[#71717a] dark:text-[#a1a1aa] hover:text-[#18181b] dark:hover:text-[#fafafa] active:scale-[0.98] cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteSlug(detail.link.slug)}
                          aria-label="Delete link"
                          className="inline-flex items-center gap-1.5 rounded-xl border border-black/[0.08] dark:border-white/[0.1] bg-[#fafafa] dark:bg-[#18181b] px-3 py-1.5 text-xs font-medium text-[#71717a] dark:text-[#a1a1aa] hover:text-red-600 dark:hover:text-red-400 hover:border-red-500/25 active:scale-[0.98] transition-[transform,color,border-color] duration-150 cursor-pointer"
                        >
                          <Trash2 className="size-3.5" />
                          <span>Delete</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Link Quick Stats */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                    <div className="rounded-xl border border-black/[0.06] dark:border-white/[0.08] bg-[#fafafa] dark:bg-[#18181b]/50 px-3 py-2.5">
                      <span className="block text-[11px] text-[#71717a] dark:text-[#a1a1aa]">
                        Total scans
                      </span>
                      <span className="mt-0.5 block text-sm font-semibold tabular-nums text-[#18181b] dark:text-[#fafafa]">
                        {detail.link.clicks.toLocaleString()}
                      </span>
                    </div>
                    <div className="rounded-xl border border-black/[0.06] dark:border-white/[0.08] bg-[#fafafa] dark:bg-[#18181b]/50 px-3 py-2.5">
                      <span className="block text-[11px] text-[#71717a] dark:text-[#a1a1aa]">
                        Unique scans
                      </span>
                      <span className="mt-0.5 block text-sm font-semibold tabular-nums text-[#18181b] dark:text-[#fafafa]">
                        {detail.link.uniqueClicks.toLocaleString()}
                      </span>
                    </div>
                    <div className="rounded-xl border border-black/[0.06] dark:border-white/[0.08] bg-[#fafafa] dark:bg-[#18181b]/50 px-3 py-2.5">
                      <span className="block text-[11px] text-[#71717a] dark:text-[#a1a1aa]">
                        Created
                      </span>
                      <span className="mt-0.5 block text-xs font-medium tabular-nums text-[#18181b] dark:text-[#fafafa]">
                        {formatShortDate(detail.link.createdAt)}
                      </span>
                    </div>
                    <div className="rounded-xl border border-black/[0.06] dark:border-white/[0.08] bg-[#fafafa] dark:bg-[#18181b]/50 px-3 py-2.5">
                      <span className="block text-[11px] text-[#71717a] dark:text-[#a1a1aa]">
                        Last scanned
                      </span>
                      <span className="mt-0.5 block text-xs font-medium tabular-nums text-[#18181b] dark:text-[#fafafa] truncate">
                        {formatDateTime(detail.link.lastScannedAt)}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Dynamic Destination Editor */}
                <form onSubmit={handleSaveDestination} className="p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-medium text-[#18181b] dark:text-[#fafafa]">
                      Edit destination
                    </h3>
                    <span className="text-[11px] text-[#71717a] dark:text-[#a1a1aa]">
                      Redirect printed QR codes without reprinting
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                    <div className="sm:col-span-7">
                      <label htmlFor="analytics-edit-url" className="sr-only">
                        Destination URL
                      </label>
                      <input
                        id="analytics-edit-url"
                        type="text"
                        value={editUrl}
                        onChange={(e) => setEditUrl(e.target.value)}
                        placeholder="https://example.com"
                        className="w-full rounded-xl border border-black/[0.08] dark:border-white/[0.1] bg-[#fafafa] dark:bg-[#09090b] px-3 py-2 text-xs text-[#18181b] dark:text-[#fafafa] placeholder:text-[#71717a] focus:outline-none focus:ring-2 focus:ring-zinc-900/15 dark:focus:ring-white/20"
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <label htmlFor="analytics-edit-label" className="sr-only">
                        Label
                      </label>
                      <input
                        id="analytics-edit-label"
                        type="text"
                        value={editLabel}
                        onChange={(e) => setEditLabel(e.target.value)}
                        placeholder="Label (optional)"
                        className="w-full rounded-xl border border-black/[0.08] dark:border-white/[0.1] bg-[#fafafa] dark:bg-[#09090b] px-3 py-2 text-xs text-[#18181b] dark:text-[#fafafa] placeholder:text-[#71717a] focus:outline-none focus:ring-2 focus:ring-zinc-900/15 dark:focus:ring-white/20"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <button
                        type="submit"
                        disabled={isSavingEdit}
                        className="w-full rounded-xl bg-[#18181b] dark:bg-white text-white dark:text-[#09090b] px-3 py-2 text-xs font-medium hover:bg-[#27272a] dark:hover:bg-[#f4f4f5] disabled:opacity-50 active:scale-[0.98] transition-[transform,background-color] duration-150 cursor-pointer"
                      >
                        {isSavingEdit ? 'Saving...' : 'Save'}
                      </button>
                    </div>
                  </div>
                </form>

                {/* 14-Day Scan Activity Bar Chart */}
                <div className="p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-medium text-[#18181b] dark:text-[#fafafa]">
                      14-day scan activity
                    </h3>
                    <span className="text-[11px] tabular-nums text-[#71717a] dark:text-[#a1a1aa]">
                      {hoveredDay
                        ? `${formatShortDate(hoveredDay.date)}: ${hoveredDay.scans.toLocaleString()} scans (${hoveredDay.unique.toLocaleString()} unique)`
                        : 'Hover a bar for daily totals'}
                    </span>
                  </div>

                  {dailyScans.length === 0 ? (
                    <p className="text-xs text-[#71717a] dark:text-[#a1a1aa]">
                      No scan activity yet
                    </p>
                  ) : (
                    <div className="space-y-1.5">
                      <div className="flex items-end gap-1.5 h-32 pt-4 px-2 pb-1 rounded-xl border border-black/[0.06] dark:border-white/[0.08] bg-[#fafafa] dark:bg-[#09090b]">
                        {dailyScans.map((day) => {
                          const heightPct =
                            maxDailyScans > 0 && day.scans > 0
                              ? Math.max(8, Math.round((day.scans / maxDailyScans) * 100))
                              : 0;

                          return (
                            <button
                              key={day.date}
                              type="button"
                              onMouseEnter={() => setHoveredDay(day)}
                              onMouseLeave={() => setHoveredDay(null)}
                              onFocus={() => setHoveredDay(day)}
                              onBlur={() => setHoveredDay(null)}
                              aria-label={`${formatShortDate(day.date)}: ${day.scans} scans, ${day.unique} unique`}
                              className="group relative flex-1 h-full flex flex-col justify-end items-center cursor-pointer focus:outline-none"
                            >
                              <div
                                className={`w-full rounded-t-[4px] transition-[height,opacity] duration-150 ${
                                  day.scans > 0
                                    ? 'bg-[#18181b] dark:bg-[#fafafa] opacity-85 group-hover:opacity-100'
                                    : 'bg-black/[0.08] dark:bg-white/[0.12]'
                                }`}
                                style={{
                                  height: day.scans > 0 ? `${heightPct}%` : '2px',
                                }}
                              />
                            </button>
                          );
                        })}
                      </div>
                      <div className="flex items-center justify-between text-[11px] tabular-nums text-[#71717a] dark:text-[#a1a1aa] px-1">
                        <span>{formatShortDate(dailyScans[0].date)}</span>
                        <span>
                          {formatShortDate(dailyScans[dailyScans.length - 1].date)}
                        </span>
                      </div>
                    </div>
                  )}
                </div>

                {/* Breakdowns: 2-Column Grid */}
                <div className="p-5 space-y-3">
                  <h3 className="text-xs font-medium text-[#18181b] dark:text-[#fafafa]">
                    Audience breakdown
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <BreakdownCard title="Devices" items={detail.analytics.devices} />
                    <BreakdownCard
                      title="Operating systems"
                      items={detail.analytics.operatingSystems}
                    />
                    <BreakdownCard title="Browsers" items={detail.analytics.browsers} />
                    <BreakdownCard title="Locations" items={detail.analytics.countries} />
                    <BreakdownCard title="Referrers" items={detail.analytics.referrers} />
                  </div>
                </div>

                {/* Recent Scans Compact Table */}
                <div className="p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-medium text-[#18181b] dark:text-[#fafafa]">
                      Recent scans
                    </h3>
                    <span className="text-[11px] tabular-nums text-[#71717a] dark:text-[#a1a1aa]">
                      {detail.analytics.recentScans.length.toLocaleString()} shown
                    </span>
                  </div>

                  {detail.analytics.recentScans.length === 0 ? (
                    <p className="text-xs text-[#71717a] dark:text-[#a1a1aa]">
                      Not scanned yet
                    </p>
                  ) : (
                    <div className="overflow-x-auto rounded-xl border border-black/[0.06] dark:border-white/[0.08]">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="border-b border-black/[0.06] dark:border-white/[0.08] bg-[#fafafa] dark:bg-[#18181b]/60 text-[11px] font-medium text-[#71717a] dark:text-[#a1a1aa]">
                            <th className="px-3 py-2">Time</th>
                            <th className="px-3 py-2">Device / OS</th>
                            <th className="px-3 py-2">Location</th>
                            <th className="px-3 py-2">Referrer</th>
                            <th className="px-3 py-2 text-right">Type</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-black/[0.06] dark:divide-white/[0.08]">
                          {detail.analytics.recentScans.map((scan) => {
                            const location = [scan.city, scan.country]
                              .filter((part) => part && part !== 'Unknown')
                              .join(', ');
                            return (
                              <tr
                                key={scan.id}
                                className="text-[#18181b] dark:text-[#fafafa]"
                              >
                                <td className="px-3 py-2 whitespace-nowrap tabular-nums text-[11px] text-[#71717a] dark:text-[#a1a1aa]">
                                  {formatDateTime(scan.timestamp)}
                                </td>
                                <td className="px-3 py-2 whitespace-nowrap">
                                  <span>{scan.device || 'Unknown'}</span>
                                  {scan.os && scan.os !== 'Unknown' && (
                                    <span className="text-[#71717a] dark:text-[#a1a1aa]">
                                      {' '}
                                      · {scan.os}
                                    </span>
                                  )}
                                </td>
                                <td className="px-3 py-2 whitespace-nowrap text-[#71717a] dark:text-[#a1a1aa]">
                                  {location || 'Unknown'}
                                </td>
                                <td className="px-3 py-2 max-w-[140px] truncate text-[#71717a] dark:text-[#a1a1aa]">
                                  {scan.referrer || 'Direct'}
                                </td>
                                <td className="px-3 py-2 whitespace-nowrap text-right">
                                  <span
                                    className={`inline-flex items-center rounded-md px-1.5 py-0.5 text-[10px] font-medium ${
                                      scan.isUnique
                                        ? 'bg-emerald-500/[0.1] text-emerald-700 dark:text-emerald-400'
                                        : 'bg-black/[0.05] dark:bg-white/[0.07] text-[#71717a] dark:text-[#a1a1aa]'
                                    }`}
                                  >
                                    {scan.isUnique ? 'New' : 'Repeat'}
                                  </span>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </>
            ) : null}
          </CardSpotlight>
        </section>
      </div>
    </div>
  );
}
