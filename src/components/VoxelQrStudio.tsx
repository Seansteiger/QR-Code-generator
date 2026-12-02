'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Crosshair,
  Download,
  Image as ImageIcon,
  Link2,
  Lock,
  Unlock,
  Video,
  X,
} from 'lucide-react';
import {
  CardSpotlight,
  SegmentedControl,
  ShimmerButton,
  ToastBanner,
} from '@/components/ui/InsporaPrimitives';
import {
  LiveScanStatus,
  OpticalMode,
  VoxelBlockShape,
  VoxelQrCanvas,
  VoxelQrCanvasHandle,
  VoxelViewMode,
} from '@/components/VoxelQrCanvas';
import {
  ThemeCategory,
  VOXEL_THEMES,
  VoxelTheme,
} from '@/lib/voxelQrGenerator';
import { CENTERPIECE_LIST } from '@/lib/voxelModels';

type CategoryFilter = 'all' | ThemeCategory;

interface ShortLinkState {
  slug: string;
  shortUrl: string;
  originalUrl: string;
  hasPassword: boolean;
  label?: string;
}

interface ToastState {
  message: string;
  tone: 'neutral' | 'success' | 'error';
}

const CATEGORY_FILTERS: { id: CategoryFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'diorama', label: 'Dioramas' },
  { id: 'scifi', label: 'Sci-Fi' },
  { id: 'nature', label: 'Nature' },
  { id: 'lifestyle', label: 'Lifestyle' },
  { id: 'retro', label: 'Retro' },
  { id: 'classic', label: 'Classic' },
];

const OPTICAL_MODES: { value: OpticalMode; label: string }[] = [
  { value: 'diorama', label: '3D Relief Diorama' },
  { value: 'anamorphic', label: 'True Anamorphic' },
];

const BLOCK_SHAPES: { value: VoxelBlockShape; label: string }[] = [
  { value: 'cube', label: 'Cube' },
  { value: 'rounded', label: 'Rounded' },
  { value: 'cylinder', label: 'Cylinder' },
];

const THEME_LIST: VoxelTheme[] = Object.values(VOXEL_THEMES);

export default function VoxelQrStudio() {
  const canvasRef = useRef<VoxelQrCanvasHandle>(null);

  // Core QR & 3D scene state
  const [websiteLink, setWebsiteLink] = useState('https://genqr.app');
  const [themeId, setThemeId] = useState<string>('kyoto-zen');
  const [centerpieceId, setCenterpieceId] = useState<string>('none');
  const [opticalMode, setOpticalMode] = useState<OpticalMode>('diorama');
  const [blockShape, setBlockShape] = useState<VoxelBlockShape>('cube');
  const [depthScale, setDepthScale] = useState<number>(0.85);
  const [viewMode, setViewMode] = useState<VoxelViewMode>('iso');
  const [showScanHud, setShowScanHud] = useState<boolean>(true);
  const [autoRotate, setAutoRotate] = useState<boolean>(false);
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('all');

  // Optional shortlink, scan tracking & password lock state
  const [showShortenPanel, setShowShortenPanel] = useState(false);
  const [linkLabel, setLinkLabel] = useState('');
  const [customSlug, setCustomSlug] = useState('');
  const [linkPassword, setLinkPassword] = useState('');
  const [isShortening, setIsShortening] = useState(false);
  const [shortLink, setShortLink] = useState<ShortLinkState | null>(null);
  const [copiedShortUrl, setCopiedShortUrl] = useState(false);
  const [isRecordingVideo, setIsRecordingVideo] = useState(false);

  // Debounced values passed to WebGL canvas
  const rawQrText = shortLink ? shortLink.shortUrl : websiteLink;
  const [debouncedText, setDebouncedText] = useState(rawQrText);
  const [debouncedDepthScale, setDebouncedDepthScale] = useState(depthScale);

  // Toast & pre-export scan gate feedback
  const [toast, setToast] = useState<ToastState | null>(null);
  const [scanGateWarning, setScanGateWarning] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback(
    (message: string, tone: ToastState['tone'] = 'neutral') => {
      setToast({ message, tone });
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      toastTimerRef.current = setTimeout(() => {
        setToast(null);
      }, 3400);
    },
    []
  );

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedText(rawQrText);
    }, 100);
    return () => clearTimeout(timer);
  }, [rawQrText]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedDepthScale(depthScale);
    }, 80);
    return () => clearTimeout(timer);
  }, [depthScale]);

  const activeTheme = VOXEL_THEMES[themeId] ?? VOXEL_THEMES['kyoto-zen'];

  const filteredThemes = useMemo(() => {
    if (categoryFilter === 'all') return THEME_LIST;
    return THEME_LIST.filter((t) => t.category === categoryFilter);
  }, [categoryFilter]);

  const handleSelectWorld = (theme: VoxelTheme) => {
    setThemeId(theme.id);
    setCenterpieceId(theme.defaultCenterpiece);
    setScanGateWarning(null);
  };

  const handleOpticalModeChange = (mode: OpticalMode) => {
    setOpticalMode(mode);
    setViewMode('iso');
    setAutoRotate(false);
    setScanGateWarning(null);
  };

  const handleScanStatusChange = useCallback((status: LiveScanStatus) => {
    if (status.verified) {
      setScanGateWarning(null);
    }
  }, []);

  const handleDownload3dPng = async () => {
    const handle = canvasRef.current;
    if (!handle) return;

    const status = handle.verifyCurrentFrame();
    if (!status.verified) {
      setScanGateWarning(
        `Current angle is not scannable (${status.reason ?? 'outside scan lock'}). PNG exported anyway.`
      );
    } else {
      setScanGateWarning(null);
    }

    await handle.exportSnapshot('png', 'current');
  };

  const handleCreateShortLink = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = websiteLink.trim();
    if (!trimmed) {
      showToast('Enter a website link first.', 'error');
      return;
    }

    const normalizedUrl = /^https?:\/\//i.test(trimmed)
      ? trimmed
      : `https://${trimmed}`;

    setIsShortening(true);
    try {
      const res = await fetch('/api/shorten', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url: normalizedUrl,
          customSlug: customSlug.trim() || undefined,
          password: linkPassword.trim() || undefined,
          label: linkLabel.trim() || undefined,
          source: '3d-qr',
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || 'Could not create tracked link.', 'error');
        return;
      }

      const origin = typeof window !== 'undefined' ? window.location.origin : '';
      const shortUrl =
        data.shortUrl && /^https?:\/\//i.test(data.shortUrl)
          ? data.shortUrl
          : `${origin}/${data.entry.slug}`;
      setShortLink({
        slug: data.entry.slug,
        shortUrl,
        originalUrl: normalizedUrl,
        hasPassword: Boolean(linkPassword.trim()),
        label: linkLabel.trim() || undefined,
      });
      setLinkLabel('');
      setCustomSlug('');
      setLinkPassword('');
      setShowShortenPanel(false);
      showToast('Tracked short link applied to 3D QR code.', 'success');
    } catch {
      showToast('Network error creating short link.', 'error');
    } finally {
      setIsShortening(false);
    }
  };

  const handleCopyShortLink = async () => {
    if (!shortLink) return;
    try {
      await navigator.clipboard.writeText(shortLink.shortUrl);
      setCopiedShortUrl(true);
      showToast('Short link copied to clipboard.', 'success');
      setTimeout(() => setCopiedShortUrl(false), 1800);
    } catch {
      showToast('Could not copy to clipboard.', 'error');
    }
  };

  const handleUnlockShortLink = () => {
    setShortLink(null);
    showToast('Reverted to direct website link.', 'neutral');
  };

  const handleRecordVideo = async () => {
    if (isRecordingVideo) return;
    setIsRecordingVideo(true);
    try {
      await canvasRef.current?.startVideoRecording(6);
    } finally {
      setIsRecordingVideo(false);
    }
  };

  return (
    <div className="space-y-4">
      {toast && (
        <ToastBanner
          message={toast.message}
          tone={toast.tone}
          onDismiss={() => setToast(null)}
        />
      )}

      {scanGateWarning && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/30 bg-amber-500/[0.08] px-3.5 py-2.5 text-xs font-medium text-amber-800 dark:text-amber-300"
        >
          <div className="flex items-center gap-2 min-w-0">
            <AlertTriangle className="size-4 shrink-0 text-amber-600 dark:text-amber-400" />
            <span className="truncate">{scanGateWarning}</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setViewMode('iso');
                canvasRef.current?.snapToScanAngle();
                setScanGateWarning(null);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 text-white px-2.5 py-1 text-[11px] font-medium hover:bg-amber-700 active:scale-[0.98] transition-[transform,background-color] duration-150 cursor-pointer"
            >
              <Crosshair className="size-3" />
              <span>Snap to 3D Scan Angle</span>
            </button>
            <button
              type="button"
              onClick={() => setScanGateWarning(null)}
              aria-label="Dismiss warning"
              className="rounded-md p-0.5 opacity-70 hover:opacity-100 active:scale-[0.98] transition-[transform,opacity] duration-150 cursor-pointer"
            >
              <X className="size-3.5" />
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left column (7/12): 3D Stage + Export Bar */}
        <div className="lg:col-span-7">
          <CardSpotlight className="flex flex-col">
            <div className="relative h-[440px] sm:h-[520px] w-full">
              <VoxelQrCanvas
                ref={canvasRef}
                text={debouncedText}
                theme={activeTheme}
                centerpieceId={centerpieceId}
                blockShape={blockShape}
                voxelHeight={0.65}
                viewMode={viewMode}
                autoRotate={autoRotate}
                opticalMode={opticalMode}
                depthScale={debouncedDepthScale}
                showScanHud={showScanHud}
                onViewModeChange={setViewMode}
                onAutoRotateChange={setAutoRotate}
                onShowScanHudChange={setShowScanHud}
                onScanStatusChange={handleScanStatusChange}
                onNotify={showToast}
              />
            </div>

            {/* Clean Export Bar */}
            <div className="border-t border-black/[0.06] dark:border-white/[0.08] px-4 py-3.5 bg-white/60 dark:bg-[#111114]">
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleDownload3dPng}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-black/[0.08] dark:border-white/[0.1] bg-white dark:bg-[#18181b] px-3.5 py-2 text-xs font-medium text-[#18181b] dark:text-[#fafafa] hover:bg-[#f4f4f5] dark:hover:bg-[#27272a] transition-[transform,background-color] duration-150 active:scale-[0.98] cursor-pointer"
                  >
                    <Download className="size-3.5" />
                    <span>Download 3D PNG</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => canvasRef.current?.exportSnapshot('png', 'scan')}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-black/[0.08] dark:border-white/[0.1] bg-white dark:bg-[#18181b] px-3.5 py-2 text-xs font-medium text-[#18181b] dark:text-[#fafafa] hover:bg-[#f4f4f5] dark:hover:bg-[#27272a] transition-[transform,background-color] duration-150 active:scale-[0.98] cursor-pointer"
                  >
                    <ImageIcon className="size-3.5" />
                    <span>Download flat PNG</span>
                  </button>
                </div>

                <ShimmerButton
                  type="button"
                  disabled={isRecordingVideo}
                  onClick={handleRecordVideo}
                  className="!px-4 !py-2 !text-xs"
                >
                  <Video className="size-3.5" />
                  <span>
                    {isRecordingVideo ? 'Recording...' : 'Record 360° video'}
                  </span>
                </ShimmerButton>
              </div>
            </div>
          </CardSpotlight>
        </div>

        {/* Right column (5/12): Studio Controls */}
        <div className="lg:col-span-5">
          <CardSpotlight className="divide-y divide-black/[0.06] dark:divide-white/[0.08]">
            {/* Section 1: Title + Website Link + Optional Shortlink/Lock */}
            <div className="p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h1 className="text-base font-semibold tracking-[-0.02em] text-[#18181b] dark:text-[#fafafa]">
                  3D QR code
                </h1>
                <span className="text-[11px] font-medium text-[#71717a] dark:text-[#a1a1aa] tabular-nums">
                  {activeTheme.name}
                </span>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="voxel-website-link"
                    className="text-xs font-medium text-[#18181b] dark:text-[#fafafa]"
                  >
                    Website link
                  </label>
                  {!shortLink && (
                    <button
                      type="button"
                      onClick={() => setShowShortenPanel((prev) => !prev)}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-[#71717a] dark:text-[#a1a1aa] hover:text-[#18181b] dark:hover:text-[#fafafa] transition-colors duration-150 cursor-pointer"
                    >
                      <Link2 className="size-3" />
                      <span>
                        {showShortenPanel ? 'Hide link options' : 'Track scans & lock'}
                      </span>
                    </button>
                  )}
                </div>

                {shortLink ? (
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-black/[0.08] dark:border-white/[0.1] bg-white dark:bg-[#18181b] px-3 py-2">
                    <div className="flex items-center gap-2 min-w-0">
                      {shortLink.hasPassword ? (
                        <Lock className="size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                      ) : (
                        <Link2 className="size-3.5 shrink-0 text-[#71717a] dark:text-[#a1a1aa]" />
                      )}
                      <span className="truncate text-xs font-mono text-[#18181b] dark:text-[#fafafa]">
                        {shortLink.shortUrl}
                      </span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={handleCopyShortLink}
                        aria-label="Copy short link"
                        className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-[#71717a] dark:text-[#a1a1aa] hover:text-[#18181b] dark:hover:text-[#fafafa] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
                      >
                        {copiedShortUrl ? (
                          <Check className="size-3.5 text-emerald-600 dark:text-emerald-400" />
                        ) : (
                          <Copy className="size-3.5" />
                        )}
                        <span>{copiedShortUrl ? 'Copied' : 'Copy'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleUnlockShortLink}
                        aria-label="Revert to website link"
                        className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-[#71717a] dark:text-[#a1a1aa] hover:text-[#18181b] dark:hover:text-[#fafafa] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
                      >
                        <Unlock className="size-3.5" />
                        <span>Unlock</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <input
                    id="voxel-website-link"
                    type="text"
                    value={websiteLink}
                    onChange={(e) => setWebsiteLink(e.target.value)}
                    placeholder="https://example.com"
                    className="w-full rounded-xl border border-black/[0.08] dark:border-white/[0.1] bg-white dark:bg-[#18181b] px-3.5 py-2.5 text-sm text-[#18181b] dark:text-[#fafafa] placeholder:text-[#a1a1aa] focus:outline-none focus:ring-2 focus:ring-black/15 dark:focus:ring-white/20 transition-[border-color,box-shadow] duration-150"
                  />
                )}

                {showShortenPanel && !shortLink && (
                  <form
                    onSubmit={handleCreateShortLink}
                    className="pt-2 space-y-2.5"
                  >
                    <input
                      type="text"
                      value={linkLabel}
                      onChange={(e) => setLinkLabel(e.target.value)}
                      placeholder="Label (optional, e.g. Storefront 3D)"
                      className="w-full rounded-xl border border-black/[0.08] dark:border-white/[0.1] bg-white dark:bg-[#18181b] px-3 py-2 text-xs text-[#18181b] dark:text-[#fafafa] placeholder:text-[#a1a1aa] focus:outline-none focus:ring-2 focus:ring-black/15 dark:focus:ring-white/20"
                    />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={customSlug}
                        onChange={(e) => setCustomSlug(e.target.value)}
                        placeholder="Custom alias (optional)"
                        className="w-full rounded-xl border border-black/[0.08] dark:border-white/[0.1] bg-white dark:bg-[#18181b] px-3 py-2 text-xs text-[#18181b] dark:text-[#fafafa] placeholder:text-[#a1a1aa] focus:outline-none focus:ring-2 focus:ring-black/15 dark:focus:ring-white/20"
                      />
                      <input
                        type="password"
                        value={linkPassword}
                        onChange={(e) => setLinkPassword(e.target.value)}
                        placeholder="Password (optional)"
                        className="w-full rounded-xl border border-black/[0.08] dark:border-white/[0.1] bg-white dark:bg-[#18181b] px-3 py-2 text-xs text-[#18181b] dark:text-[#fafafa] placeholder:text-[#a1a1aa] focus:outline-none focus:ring-2 focus:ring-black/15 dark:focus:ring-white/20"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={isShortening}
                      className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#18181b] dark:bg-white text-white dark:text-[#09090b] px-3.5 py-2 text-xs font-medium hover:bg-[#27272a] dark:hover:bg-[#f4f4f5] disabled:opacity-50 transition-[transform,background-color] duration-150 active:scale-[0.98] cursor-pointer"
                    >
                      <Link2 className="size-3.5" />
                      <span>
                        {isShortening ? 'Creating link...' : 'Track scans'}
                      </span>
                    </button>
                  </form>
                )}
              </div>
            </div>

            {/* Section 2: World Selector */}
            <div className="p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-[#18181b] dark:text-[#fafafa]">
                  World
                </span>
                <span className="text-[11px] text-[#71717a] dark:text-[#a1a1aa] tabular-nums">
                  {filteredThemes.length} worlds
                </span>
              </div>

              {/* Category Filter Pills */}
              <div className="flex flex-wrap gap-1.5">
                {CATEGORY_FILTERS.map((cat) => {
                  const isActive = categoryFilter === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setCategoryFilter(cat.id)}
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition-[transform,background-color,color] duration-150 active:scale-[0.98] cursor-pointer ${
                        isActive
                          ? 'bg-[#18181b] dark:bg-white text-white dark:text-[#09090b]'
                          : 'bg-black/[0.04] dark:bg-white/[0.06] text-[#71717a] dark:text-[#a1a1aa] hover:text-[#18181b] dark:hover:text-[#fafafa]'
                      }`}
                    >
                      {cat.label}
                    </button>
                  );
                })}
              </div>

              {/* 2-Column World Grid */}
              <div className="grid grid-cols-2 gap-2 max-h-[240px] overflow-y-auto pr-0.5">
                {filteredThemes.map((t) => {
                  const isSelected = t.id === themeId;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => handleSelectWorld(t)}
                      aria-pressed={isSelected}
                      className={`flex items-center gap-2.5 rounded-xl border px-3 py-2 text-left transition-[transform,border-color,background-color] duration-150 active:scale-[0.98] cursor-pointer ${
                        isSelected
                          ? 'border-[#18181b] dark:border-white bg-white dark:bg-[#1f1f23]'
                          : 'border-black/[0.06] dark:border-white/[0.08] bg-white/60 dark:bg-[#18181b]/70 hover:bg-white dark:hover:bg-[#18181b]'
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className="flex size-6 shrink-0 items-center justify-center rounded-lg border border-black/10 dark:border-white/15 overflow-hidden"
                        style={{ backgroundColor: t.backgroundColor }}
                      >
                        <span
                          className="size-2.5 rounded-xs"
                          style={{ backgroundColor: t.accentGlowColor }}
                        />
                      </span>
                      <span className="min-w-0 truncate text-xs font-medium text-[#18181b] dark:text-[#fafafa]">
                        {t.name}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Section 3: Optical Mode, 3D Depth / Relief, Block shape, Centerpiece */}
            <div className="p-5 space-y-4">
              {/* Optical Mode Switcher */}
              <div className="space-y-1.5">
                <span className="block text-xs font-medium text-[#18181b] dark:text-[#fafafa]">
                  3D Optical mode
                </span>
                <SegmentedControl
                  options={OPTICAL_MODES}
                  value={opticalMode}
                  onChange={handleOpticalModeChange}
                  className="w-full"
                />
              </div>

              {/* 3D Depth / Relief slider */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="voxel-depth-scale"
                    className="text-xs font-medium text-[#18181b] dark:text-[#fafafa]"
                  >
                    3D Depth / Relief
                  </label>
                  <span className="text-xs font-mono text-[#71717a] dark:text-[#a1a1aa] tabular-nums">
                    {depthScale.toFixed(2)}x
                  </span>
                </div>
                <input
                  id="voxel-depth-scale"
                  type="range"
                  min={0.25}
                  max={1.8}
                  step={0.05}
                  value={depthScale}
                  onChange={(e) => setDepthScale(parseFloat(e.target.value))}
                  className="w-full accent-[#18181b] dark:accent-white cursor-pointer"
                />
              </div>

              {/* Block shape */}
              <div className="space-y-1.5">
                <span className="block text-xs font-medium text-[#18181b] dark:text-[#fafafa]">
                  Block shape
                </span>
                <SegmentedControl
                  options={BLOCK_SHAPES}
                  value={blockShape}
                  onChange={setBlockShape}
                  className="w-full"
                />
              </div>

              {/* Centerpiece */}
              <div className="space-y-1.5">
                <label
                  htmlFor="voxel-centerpiece"
                  className="block text-xs font-medium text-[#18181b] dark:text-[#fafafa]"
                >
                  Centerpiece
                </label>
                <select
                  id="voxel-centerpiece"
                  value={centerpieceId}
                  onChange={(e) => setCenterpieceId(e.target.value)}
                  className="w-full rounded-xl border border-black/[0.08] dark:border-white/[0.1] bg-white dark:bg-[#18181b] px-3 py-2 text-xs font-medium text-[#18181b] dark:text-[#fafafa] focus:outline-none focus:ring-2 focus:ring-black/15 dark:focus:ring-white/20 cursor-pointer"
                >
                  {CENTERPIECE_LIST.map((cp) => (
                    <option key={cp.id} value={cp.id}>
                      {cp.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </CardSpotlight>
        </div>
      </div>
    </div>
  );
}
