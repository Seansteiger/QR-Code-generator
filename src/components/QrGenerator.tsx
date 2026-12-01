'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import QRCodeStyling, {
  CornerDotType,
  CornerSquareType,
  DotType,
  ErrorCorrectionLevel,
  Options,
} from 'qr-code-styling';
import {
  AlertTriangle,
  BarChart3,
  Check,
  Copy,
  Download,
  FileText,
  Frame,
  Image as ImageIcon,
  Link2,
  Lock,
  Palette,
  Trash2,
  Unlock,
  Upload,
  User,
  Wifi,
} from 'lucide-react';
import { toJpeg, toPng } from 'html-to-image';
import {
  CardSpotlight,
  SegmentedControl,
  ShimmerButton,
  ToastBanner,
} from '@/components/ui/InsporaPrimitives';

type ContentType = 'url' | 'wifi' | 'vcard' | 'text';
type CustomizeTab = 'content' | 'style' | 'frame' | 'logo';
type ExportResolution = '512' | '1024' | '2048';
type ToastTone = 'neutral' | 'success' | 'error';

interface ToastState {
  message: string;
  tone: ToastTone;
}

interface ColorPreset {
  id: string;
  label: string;
  fg: string;
  bg: string;
}

const COLOR_PRESETS: ColorPreset[] = [
  { id: 'classic', label: 'Classic Black', fg: '#18181b', bg: '#ffffff' },
  { id: 'slate', label: 'Slate Ink', fg: '#334155', bg: '#f8fafc' },
  { id: 'forest', label: 'Forest', fg: '#14532d', bg: '#f0fdf4' },
  { id: 'navy', label: 'Deep Navy', fg: '#1e3a8a', bg: '#eff6ff' },
  { id: 'terracotta', label: 'Terracotta', fg: '#9a3412', bg: '#fff7ed' },
  { id: 'inverted', label: 'Inverted Dark', fg: '#fafafa', bg: '#18181b' },
];

const ERROR_LEVELS: { value: ErrorCorrectionLevel; label: string; hint: string }[] = [
  { value: 'L', label: 'L (7%)', hint: 'Compact' },
  { value: 'M', label: 'M (15%)', hint: 'Standard' },
  { value: 'Q', label: 'Q (25%)', hint: 'Resilient' },
  { value: 'H', label: 'H (30%)', hint: 'Best for logos' },
];

const DOT_PATTERNS: { id: DotType; label: string }[] = [
  { id: 'square', label: 'Square' },
  { id: 'rounded', label: 'Rounded' },
  { id: 'dots', label: 'Dots' },
  { id: 'extra-rounded', label: 'Smooth' },
  { id: 'classy', label: 'Classy' },
];

const CORNER_FRAMES: { id: CornerSquareType; label: string }[] = [
  { id: 'square', label: 'Square' },
  { id: 'extra-rounded', label: 'Rounded' },
  { id: 'dot', label: 'Circle' },
];

const CORNER_DOTS: { id: CornerDotType; label: string }[] = [
  { id: 'square', label: 'Square' },
  { id: 'dot', label: 'Circle' },
];

interface FrameOption {
  id: string;
  label: string;
}

const FRAME_OPTIONS: FrameOption[] = [
  { id: 'none', label: 'None' },
  { id: 'bottom-solid', label: 'Bottom Bar' },
  { id: 'bottom-tooltip', label: 'Bottom Tag' },
  { id: 'top-solid', label: 'Top Bar' },
  { id: 'top-tooltip', label: 'Top Tag' },
  { id: 'polaroid', label: 'Card' },
  { id: 'phone', label: 'Phone' },
  { id: 'badge', label: 'Badge' },
  { id: 'ticket', label: 'Ticket' },
  { id: 'monitor', label: 'Display' },
  { id: 'clipboard', label: 'Board' },
];

function normalizeHex(hex: string): string | null {
  const clean = hex.trim().replace('#', '');
  if (/^[0-9a-fA-F]{6}$/.test(clean)) return `#${clean.toLowerCase()}`;
  if (/^[0-9a-fA-F]{3}$/.test(clean)) {
    return `#${clean[0]}${clean[0]}${clean[1]}${clean[1]}${clean[2]}${clean[2]}`.toLowerCase();
  }
  return null;
}

function getLuminance(hex: string): number {
  const norm = normalizeHex(hex);
  if (!norm) return 0;
  const r = parseInt(norm.slice(1, 3), 16) / 255;
  const g = parseInt(norm.slice(3, 5), 16) / 255;
  const b = parseInt(norm.slice(5, 7), 16) / 255;

  const [lr, lg, lb] = [r, g, b].map((v) =>
    v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)
  );
  return 0.2126 * lr + 0.7152 * lg + 0.0722 * lb;
}

function getContrastRatio(hex1: string, hex2: string): number {
  const l1 = getLuminance(hex1);
  const l2 = getLuminance(hex2);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

function getReadableTextColor(surfaceHex: string): '#ffffff' | '#18181b' {
  const whiteContrast = getContrastRatio(surfaceHex, '#ffffff');
  const darkContrast = getContrastRatio(surfaceHex, '#18181b');
  return whiteContrast >= darkContrast ? '#ffffff' : '#18181b';
}

function escapeWifiField(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/:/g, '\\:').replace(/,/g, '\\,');
}

function FrameThumbnail({ id }: { id: string }) {
  switch (id) {
    case 'none':
      return (
        <div className="w-7 h-7 rounded border border-dashed border-current/40 flex items-center justify-center">
          <div className="w-3.5 h-3.5 rounded-[2px] border border-current/60" />
        </div>
      );
    case 'bottom-solid':
      return (
        <div className="w-7 h-7 rounded border-2 border-current flex flex-col justify-end overflow-hidden">
          <div className="w-full h-2 bg-current" />
        </div>
      );
    case 'bottom-tooltip':
      return (
        <div className="w-7 h-7 rounded border-2 border-current flex flex-col justify-end relative">
          <div className="w-full h-2 bg-current" />
          <div className="w-1.5 h-1.5 bg-current rotate-45 absolute -bottom-1 left-1/2 -translate-x-1/2" />
        </div>
      );
    case 'top-solid':
      return (
        <div className="w-7 h-7 rounded border-2 border-current flex flex-col justify-start overflow-hidden">
          <div className="w-full h-2 bg-current" />
        </div>
      );
    case 'top-tooltip':
      return (
        <div className="w-7 h-7 rounded border-2 border-current flex flex-col justify-start relative">
          <div className="w-full h-2 bg-current" />
          <div className="w-1.5 h-1.5 bg-current rotate-45 absolute -top-1 left-1/2 -translate-x-1/2" />
        </div>
      );
    case 'polaroid':
      return (
        <div className="w-6 h-8 rounded-[3px] border-2 border-current p-0.5 flex flex-col">
          <div className="w-full h-4 bg-current/30 rounded-[1px]" />
        </div>
      );
    case 'phone':
      return (
        <div className="w-5 h-8 rounded-md border-2 border-current flex flex-col items-center pt-1 gap-1">
          <div className="w-2 h-0.5 rounded-full bg-current" />
          <div className="w-3 h-3 bg-current/30 rounded-[1px]" />
        </div>
      );
    case 'badge':
      return (
        <div className="w-7 h-7 rounded-full border-2 border-current flex items-center justify-center">
          <div className="w-3 h-3 bg-current/30 rounded-[1px]" />
        </div>
      );
    case 'ticket':
      return (
        <div className="w-6 h-8 rounded border border-dashed border-current flex flex-col items-center justify-center p-1">
          <div className="w-full h-0.5 border-b border-dashed border-current mb-1" />
          <div className="w-3.5 h-3.5 bg-current/30 rounded-[1px]" />
        </div>
      );
    case 'monitor':
      return (
        <div className="w-8 h-6 rounded border-2 border-current flex items-center justify-center relative">
          <div className="w-4 h-2.5 bg-current/30 rounded-[1px]" />
          <div className="w-2.5 h-1 bg-current absolute -bottom-1.5 rounded-b-[1px]" />
        </div>
      );
    case 'clipboard':
      return (
        <div className="w-6 h-8 rounded border-2 border-current flex items-center justify-center relative">
          <div className="w-3 h-1 bg-current rounded-t-[1px] absolute -top-1" />
          <div className="w-3.5 h-3.5 bg-current/30 rounded-[1px]" />
        </div>
      );
    default:
      return null;
  }
}

export default function QrGenerator() {
  const [customizeTab, setCustomizeTab] = useState<CustomizeTab>('content');
  const [contentType, setContentType] = useState<ContentType>('url');

  // Content state
  const [urlInput, setUrlInput] = useState('https://example.com');
  const [wifiSsid, setWifiSsid] = useState('');
  const [wifiPassword, setWifiPassword] = useState('');
  const [wifiEncryption, setWifiEncryption] = useState<'WPA' | 'WEP' | 'nopass'>('WPA');
  const [vcardFirst, setVcardFirst] = useState('');
  const [vcardLast, setVcardLast] = useState('');
  const [vcardMobile, setVcardMobile] = useState('');
  const [vcardEmail, setVcardEmail] = useState('');
  const [vcardOrg, setVcardOrg] = useState('');
  const [vcardWeb, setVcardWeb] = useState('');
  const [textInput, setTextInput] = useState('');

  // Style state
  const [fgColor, setFgColor] = useState('#18181b');
  const [fgColor2, setFgColor2] = useState('#2563eb');
  const [useGradient, setUseGradient] = useState(false);
  const [gradientAngle, setGradientAngle] = useState(45);
  const [bgColor, setBgColor] = useState('#ffffff');

  const [customEyeColors, setCustomEyeColors] = useState(false);
  const [eyeFrameColor, setEyeFrameColor] = useState('#18181b');
  const [eyeBallColor, setEyeBallColor] = useState('#2563eb');

  const [dotType, setDotType] = useState<DotType>('square');
  const [cornerSquareType, setCornerSquareType] = useState<CornerSquareType>('square');
  const [cornerDotType, setCornerDotType] = useState<CornerDotType>('square');
  const [errorCorrectionLevel, setErrorCorrectionLevel] = useState<ErrorCorrectionLevel>('M');

  // Frame state
  const [frameType, setFrameType] = useState<string>('none');
  const [frameText, setFrameText] = useState('SCAN ME');

  // Logo state
  const [logoBase64, setLogoBase64] = useState<string | null>(null);
  const [logoScale, setLogoScale] = useState(0.16);
  const [hideLogoBackground, setHideLogoBackground] = useState(true);

  // Scan tracking & optional password lock state
  const [trackLabel, setTrackLabel] = useState('');
  const [password, setPassword] = useState('');
  const [trackedUrl, setTrackedUrl] = useState<string | null>(null);
  const [trackedHasPassword, setTrackedHasPassword] = useState(false);
  const [isTrackingLink, setIsTrackingLink] = useState(false);
  const [trackError, setTrackError] = useState('');
  const [copiedTracked, setCopiedTracked] = useState(false);

  // Export state
  const [exportSize, setExportSize] = useState<ExportResolution>('1024');
  const [isExporting, setIsExporting] = useState(false);
  const [copiedImage, setCopiedImage] = useState(false);

  // Toast feedback
  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((message: string, tone: ToastTone = 'neutral') => {
    setToast({ message, tone });
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => {
      setToast(null);
    }, 3200);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  // Refs
  const qrContainerRef = useRef<HTMLDivElement>(null);
  const qrInstanceRef = useRef<QRCodeStyling | null>(null);
  const frameRef = useRef<HTMLDivElement>(null);

  const rawPayload = useMemo(() => {
    switch (contentType) {
      case 'url': {
        const trimmed = urlInput.trim();
        if (!trimmed) return 'https://example.com';
        return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
      }
      case 'wifi': {
        const ssid = escapeWifiField(wifiSsid.trim());
        const pass = wifiEncryption !== 'nopass' ? escapeWifiField(wifiPassword) : '';
        return `WIFI:S:${ssid};T:${wifiEncryption};P:${pass};H:false;;`;
      }
      case 'vcard': {
        const fullName = `${vcardFirst.trim()} ${vcardLast.trim()}`.trim();
        return [
          'BEGIN:VCARD',
          'VERSION:3.0',
          `N:${vcardLast.trim()};${vcardFirst.trim()};;;`,
          `FN:${fullName || 'Contact'}`,
          vcardOrg.trim() ? `ORG:${vcardOrg.trim()}` : '',
          vcardMobile.trim() ? `TEL;TYPE=CELL:${vcardMobile.trim()}` : '',
          vcardEmail.trim() ? `EMAIL:${vcardEmail.trim()}` : '',
          vcardWeb.trim() ? `URL:${vcardWeb.trim()}` : '',
          'END:VCARD',
        ]
          .filter(Boolean)
          .join('\n');
      }
      case 'text':
      default:
        return textInput || ' ';
    }
  }, [
    contentType,
    urlInput,
    wifiSsid,
    wifiPassword,
    wifiEncryption,
    vcardFirst,
    vcardLast,
    vcardOrg,
    vcardMobile,
    vcardEmail,
    vcardWeb,
    textInput,
  ]);

  const effectiveData = trackedUrl || rawPayload;

  const buildQrOptions = useCallback(
    (size: number, drawType: 'svg' | 'canvas'): Options => {
      const dotsOptions: NonNullable<Options['dotsOptions']> = useGradient
        ? {
            type: dotType,
            gradient: {
              type: 'linear',
              rotation: (gradientAngle * Math.PI) / 180,
              colorStops: [
                { offset: 0, color: fgColor },
                { offset: 1, color: fgColor2 },
              ],
            },
          }
        : {
            type: dotType,
            color: fgColor,
          };

      const cornersSquareOptions: NonNullable<Options['cornersSquareOptions']> = {
        type: cornerSquareType,
        color: customEyeColors ? eyeFrameColor : fgColor,
      };

      const cornersDotOptions: NonNullable<Options['cornersDotOptions']> = {
        type: cornerDotType,
        color: customEyeColors ? eyeBallColor : fgColor,
      };

      return {
        width: size,
        height: size,
        type: drawType,
        data: effectiveData,
        qrOptions: {
          errorCorrectionLevel,
        },
        dotsOptions,
        backgroundOptions: {
          color: bgColor,
        },
        cornersSquareOptions,
        cornersDotOptions,
        imageOptions: {
          hideBackgroundDots: hideLogoBackground,
          imageSize: logoScale,
          margin: 4,
        },
        image: logoBase64 || undefined,
      };
    },
    [
      useGradient,
      dotType,
      gradientAngle,
      fgColor,
      fgColor2,
      cornerSquareType,
      customEyeColors,
      eyeFrameColor,
      cornerDotType,
      eyeBallColor,
      effectiveData,
      errorCorrectionLevel,
      bgColor,
      hideLogoBackground,
      logoScale,
      logoBase64,
    ]
  );

  // Initialize QRCodeStyling once on client mount
  useEffect(() => {
    if (!qrContainerRef.current || qrInstanceRef.current) return;
    const instance = new QRCodeStyling(buildQrOptions(210, 'svg'));
    qrInstanceRef.current = instance;
    qrContainerRef.current.innerHTML = '';
    instance.append(qrContainerRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Debounced live QR update (80ms) so dragging color pickers & sliders stays smooth
  useEffect(() => {
    if (!qrInstanceRef.current) return;
    const timer = setTimeout(() => {
      qrInstanceRef.current?.update(buildQrOptions(210, 'svg'));
    }, 80);
    return () => clearTimeout(timer);
  }, [buildQrOptions]);

  // Contrast computation
  const minContrast = useMemo(() => {
    const c1 = getContrastRatio(fgColor, bgColor);
    const c2 = useGradient ? getContrastRatio(fgColor2, bgColor) : c1;
    const eyeF = customEyeColors ? getContrastRatio(eyeFrameColor, bgColor) : c1;
    const eyeB = customEyeColors ? getContrastRatio(eyeBallColor, bgColor) : c1;
    return Math.min(c1, c2, eyeF, eyeB);
  }, [fgColor, bgColor, useGradient, fgColor2, customEyeColors, eyeFrameColor, eyeBallColor]);

  const isLowContrast = minContrast < 2.5;
  const frameTextColor = useMemo(() => getReadableTextColor(fgColor), [fgColor]);
  const bgContrastTextColor = useMemo(() => getReadableTextColor(bgColor), [bgColor]);

  const handleUrlChange = (value: string) => {
    setUrlInput(value);
    if (trackedUrl) {
      setTrackedUrl(null);
      setTrackedHasPassword(false);
    }
    if (trackError) setTrackError('');
  };

  const handleContentTypeChange = (next: ContentType) => {
    setContentType(next);
    if (trackedUrl) {
      setTrackedUrl(null);
      setTrackedHasPassword(false);
    }
    if (trackError) setTrackError('');
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      showToast('Logo image must be under 2 MB.', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = (event) => {
      const result = event.target?.result;
      if (typeof result === 'string') {
        setLogoBase64(result);
        setErrorCorrectionLevel('H');
        showToast('Logo added. Error correction set to H (30%).', 'success');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleTrackLink = async () => {
    const trimmed = urlInput.trim();
    if (!trimmed) {
      setTrackError('Enter a URL first.');
      return;
    }
    const formatted = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    try {
      new URL(formatted);
    } catch {
      setTrackError('Enter a valid URL.');
      return;
    }

    const trimmedPassword = password.trim();
    const trimmedLabel = trackLabel.trim();

    setIsTrackingLink(true);
    setTrackError('');

    try {
      const res = await fetch('/api/shorten', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url: formatted,
          label: trimmedLabel || undefined,
          password: trimmedPassword || undefined,
          source: 'qr',
        }),
      });
      const resData: {
        shortUrl?: string;
        entry?: { slug: string };
        error?: string;
      } = await res.json();
      if (!res.ok || !resData.entry) {
        throw new Error(resData.error || 'Could not create tracked link.');
      }

      const short =
        resData.shortUrl && /^https?:\/\//i.test(resData.shortUrl)
          ? resData.shortUrl
          : `${window.location.origin}/${resData.entry.slug}`;

      setTrackedUrl(short);
      setTrackedHasPassword(Boolean(trimmedPassword));
      showToast(
        trimmedPassword
          ? 'Protected & tracked QR link ready.'
          : 'Tracked dynamic QR link ready.',
        'success'
      );
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Could not create tracked link.';
      setTrackError(message);
      showToast(message, 'error');
    } finally {
      setIsTrackingLink(false);
    }
  };

  const handleCopyTrackedUrl = async () => {
    if (!trackedUrl) return;
    try {
      await navigator.clipboard.writeText(trackedUrl);
      setCopiedTracked(true);
      showToast('Tracked link copied.', 'success');
      setTimeout(() => setCopiedTracked(false), 2000);
    } catch {
      showToast('Could not copy to clipboard.', 'error');
    }
  };

  const handleCopyImage = async () => {
    const size = Number(exportSize);
    setIsExporting(true);
    try {
      const exportQr = new QRCodeStyling(buildQrOptions(size, 'canvas'));
      const raw = await exportQr.getRawData('png');
      if (!(raw instanceof Blob)) {
        throw new Error('Could not render PNG image.');
      }
      if (typeof ClipboardItem === 'undefined' || !navigator.clipboard?.write) {
        throw new Error('Image clipboard is not supported in this browser.');
      }
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': raw })]);
      setCopiedImage(true);
      showToast(`Copied ${size}px QR image to clipboard.`, 'success');
      setTimeout(() => setCopiedImage(false), 2000);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to copy QR image.';
      showToast(message, 'error');
    } finally {
      setIsExporting(false);
    }
  };

  const handleDownloadStandalone = async (format: 'png' | 'svg') => {
    const size = format === 'svg' ? 1024 : Number(exportSize);
    setIsExporting(true);
    try {
      const exportQr = new QRCodeStyling(
        buildQrOptions(size, format === 'svg' ? 'svg' : 'canvas')
      );
      await exportQr.download({
        name: `genqr-${format === 'svg' ? 'vector' : size}-${Date.now()}`,
        extension: format,
      });
      showToast(
        format === 'svg' ? 'Downloaded SVG file.' : `Downloaded ${size}px PNG.`,
        'success'
      );
    } catch {
      showToast(`Failed to download ${format.toUpperCase()}.`, 'error');
    } finally {
      setIsExporting(false);
    }
  };

  const handleDownloadFramed = async (format: 'png' | 'jpeg') => {
    if (!frameRef.current) return;
    setIsExporting(true);
    try {
      const dataUrl =
        format === 'png'
          ? await toPng(frameRef.current, { cacheBust: true, pixelRatio: 2.5 })
          : await toJpeg(frameRef.current, {
              cacheBust: true,
              pixelRatio: 2.5,
              quality: 0.96,
              backgroundColor: '#ffffff',
            });

      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `genqr-framed-${Date.now()}.${format}`;
      a.click();
      showToast(`Downloaded framed ${format.toUpperCase()}.`, 'success');
    } catch {
      showToast('Failed to export framed image.', 'error');
    } finally {
      setIsExporting(false);
    }
  };

  const inputClass =
    'w-full rounded-xl border border-black/[0.08] dark:border-white/[0.1] bg-[#fafafa] dark:bg-[#09090b] px-3.5 py-2.5 text-sm text-[#18181b] dark:text-[#fafafa] placeholder:text-[#71717a] dark:placeholder:text-[#a1a1aa] focus:outline-none focus:ring-2 focus:ring-zinc-900/15 dark:focus:ring-white/20 transition-[box-shadow,border-color] duration-150';

  const labelClass =
    'block text-xs font-medium text-[#71717a] dark:text-[#a1a1aa] mb-1.5';

  const renderFramedQr = () => {
    const qrBox = (
      <div
        className="rounded-lg overflow-hidden p-2 flex items-center justify-center"
        style={{ backgroundColor: bgColor }}
      >
        <div ref={qrContainerRef} className="leading-none" />
      </div>
    );

    if (frameType === 'none') {
      return (
        <div
          className="rounded-2xl p-2 border border-black/[0.06] dark:border-white/[0.08]"
          style={{ backgroundColor: bgColor }}
        >
          {qrBox}
        </div>
      );
    }

    if (frameType === 'bottom-solid' || frameType === 'bottom-tooltip') {
      return (
        <div className="relative flex flex-col items-center">
          <div
            className="rounded-[20px] overflow-hidden border-[4px] flex flex-col items-center"
            style={{ borderColor: fgColor, backgroundColor: bgColor }}
          >
            <div className="p-2">{qrBox}</div>
            <div
              className="w-full py-2 px-4 text-center text-xs font-bold tracking-wider uppercase"
              style={{ backgroundColor: fgColor, color: frameTextColor }}
            >
              {frameText || 'SCAN ME'}
            </div>
          </div>
          {frameType === 'bottom-tooltip' && (
            <div
              className="w-3.5 h-3.5 rotate-45 -mt-2"
              style={{ backgroundColor: fgColor }}
            />
          )}
        </div>
      );
    }

    if (frameType === 'top-solid' || frameType === 'top-tooltip') {
      return (
        <div className="relative flex flex-col items-center">
          {frameType === 'top-tooltip' && (
            <div
              className="w-3.5 h-3.5 rotate-45 -mb-2 z-10"
              style={{ backgroundColor: fgColor }}
            />
          )}
          <div
            className="rounded-[20px] overflow-hidden border-[4px] flex flex-col items-center"
            style={{ borderColor: fgColor, backgroundColor: bgColor }}
          >
            <div
              className="w-full py-2 px-4 text-center text-xs font-bold tracking-wider uppercase"
              style={{ backgroundColor: fgColor, color: frameTextColor }}
            >
              {frameText || 'SCAN ME'}
            </div>
            <div className="p-2">{qrBox}</div>
          </div>
        </div>
      );
    }

    if (frameType === 'polaroid') {
      return (
        <div className="rounded-xl bg-[#fafafa] border border-black/10 p-4 pb-6 flex flex-col items-center shadow-sm">
          {qrBox}
          <span className="mt-3 text-sm font-semibold text-[#18181b] tracking-wide">
            {frameText || 'SCAN ME'}
          </span>
        </div>
      );
    }

    if (frameType === 'phone') {
      return (
        <div className="rounded-[28px] bg-[#18181b] border-[6px] border-[#27272a] px-3.5 pt-7 pb-5 flex flex-col items-center relative">
          <div className="w-14 h-1 rounded-full bg-[#3f3f46] absolute top-3" />
          {qrBox}
          <span className="mt-3 text-xs font-semibold tracking-wider uppercase text-white">
            {frameText || 'SCAN ME'}
          </span>
          <div className="w-10 h-1 rounded-full bg-white/25 mt-3" />
        </div>
      );
    }

    if (frameType === 'badge') {
      return (
        <div
          className="rounded-full p-7 border-[5px] flex flex-col items-center justify-center aspect-square"
          style={{ borderColor: fgColor, backgroundColor: bgColor }}
        >
          {qrBox}
          <span
            className="mt-2 text-[11px] font-bold tracking-wider uppercase text-center max-w-[140px] truncate"
            style={{ color: bgContrastTextColor }}
          >
            {frameText || 'SCAN ME'}
          </span>
        </div>
      );
    }

    if (frameType === 'ticket') {
      return (
        <div
          className="rounded-xl p-4 border-2 border-dashed flex flex-col items-center"
          style={{ borderColor: fgColor, backgroundColor: bgColor }}
        >
          <div
            className="w-full text-center text-[11px] font-bold tracking-wider uppercase pb-2.5 mb-2.5 border-b border-dashed"
            style={{ borderColor: fgColor, color: bgContrastTextColor }}
          >
            {frameText || 'SCAN ME'}
          </div>
          {qrBox}
        </div>
      );
    }

    if (frameType === 'monitor') {
      return (
        <div className="flex flex-col items-center">
          <div className="rounded-xl bg-[#e4e4e7] border-4 border-[#a1a1aa] p-3 pb-4 flex flex-col items-center">
            {qrBox}
            <span className="mt-2 text-[11px] font-bold tracking-wider uppercase text-[#18181b]">
              {frameText || 'SCAN ME'}
            </span>
          </div>
          <div className="w-10 h-4 bg-[#a1a1aa]" />
          <div className="w-20 h-1.5 rounded-full bg-[#71717a]" />
        </div>
      );
    }

    // clipboard
    return (
      <div className="relative pt-3 flex flex-col items-center">
        <div className="w-16 h-4 rounded-t-md bg-[#71717a] border border-[#52525b] absolute top-0 z-10" />
        <div className="rounded-xl bg-[#e4e4e7] border-2 border-[#a1a1aa] p-4 pt-5 flex flex-col items-center">
          {qrBox}
          <span className="mt-2.5 text-[11px] font-bold tracking-wider uppercase text-[#18181b]">
            {frameText || 'SCAN ME'}
          </span>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      <ToastBanner
        message={toast?.message ?? null}
        tone={toast?.tone}
        onDismiss={() => setToast(null)}
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
        {/* Left: Segmented Studio Controls (7 cols) */}
        <section className="lg:col-span-7 rounded-[20px] border border-black/[0.06] dark:border-white/[0.08] bg-white dark:bg-[#111114] p-5 sm:p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-5 border-b border-black/[0.06] dark:border-white/[0.08]">
            <h1 className="text-base font-semibold tracking-tight text-[#18181b] dark:text-[#fafafa]">
              Create QR code
            </h1>

            <SegmentedControl<CustomizeTab>
              value={customizeTab}
              onChange={setCustomizeTab}
              options={[
                { value: 'content', label: 'Content', icon: <FileText className="w-3.5 h-3.5" /> },
                { value: 'style', label: 'Style', icon: <Palette className="w-3.5 h-3.5" /> },
                { value: 'frame', label: 'Frame', icon: <Frame className="w-3.5 h-3.5" /> },
                { value: 'logo', label: 'Logo', icon: <ImageIcon className="w-3.5 h-3.5" /> },
              ]}
            />
          </div>

          <div className="pt-5">
            {/* TAB 1: CONTENT */}
            {customizeTab === 'content' && (
              <div className="space-y-6">
                <div>
                  <span className={labelClass}>Type</span>
                  <SegmentedControl<ContentType>
                    value={contentType}
                    onChange={handleContentTypeChange}
                    className="w-full"
                    options={[
                      { value: 'url', label: 'Link', icon: <Link2 className="w-3.5 h-3.5" /> },
                      { value: 'wifi', label: 'Wi-Fi', icon: <Wifi className="w-3.5 h-3.5" /> },
                      { value: 'vcard', label: 'Contact', icon: <User className="w-3.5 h-3.5" /> },
                      { value: 'text', label: 'Text', icon: <FileText className="w-3.5 h-3.5" /> },
                    ]}
                  />
                </div>

                {contentType === 'url' && (
                  <div className="space-y-5">
                    <div>
                      <label htmlFor="qr-url-input" className={labelClass}>
                        Website link
                      </label>
                      <input
                        id="qr-url-input"
                        type="text"
                        className={inputClass}
                        value={urlInput}
                        onChange={(e) => handleUrlChange(e.target.value)}
                        placeholder="https://example.com"
                      />
                    </div>

                    <div className="pt-5 border-t border-black/[0.06] dark:border-white/[0.08] space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 text-xs font-medium text-[#18181b] dark:text-[#fafafa]">
                          <BarChart3 className="w-3.5 h-3.5 text-[#71717a] dark:text-[#a1a1aa]" />
                          <span>Track scans &amp; dynamic link</span>
                        </div>
                        {trackedUrl && (
                          <button
                            type="button"
                            onClick={() => {
                              setTrackedUrl(null);
                              setTrackedHasPassword(false);
                              setTrackError('');
                              showToast('Reverted to direct link.', 'neutral');
                            }}
                            className="inline-flex items-center gap-1 text-xs font-medium text-[#71717a] hover:text-[#18181b] dark:text-[#a1a1aa] dark:hover:text-[#fafafa] active:scale-[0.98] transition-[transform,color] duration-150 cursor-pointer"
                          >
                            <Unlock className="w-3 h-3" />
                            Revert to direct URL
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div>
                          <label htmlFor="qr-track-label" className={labelClass}>
                            Label (optional)
                          </label>
                          <input
                            id="qr-track-label"
                            type="text"
                            className={inputClass}
                            value={trackLabel}
                            onChange={(e) => setTrackLabel(e.target.value)}
                            placeholder="e.g. Packaging, Flyer"
                            disabled={trackedUrl !== null}
                          />
                        </div>
                        <div>
                          <label htmlFor="qr-lock-password" className={labelClass}>
                            Password (optional)
                          </label>
                          <input
                            id="qr-lock-password"
                            type="password"
                            className={inputClass}
                            value={password}
                            onChange={(e) => {
                              setPassword(e.target.value);
                              if (trackError) setTrackError('');
                            }}
                            placeholder="Require password to open"
                            disabled={trackedUrl !== null}
                          />
                        </div>
                      </div>

                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                        <p className="text-[11px] text-[#71717a] dark:text-[#a1a1aa]">
                          Count scans and edit the destination later in Analytics.
                        </p>
                        <button
                          type="button"
                          onClick={handleTrackLink}
                          disabled={isTrackingLink || !urlInput.trim() || trackedUrl !== null}
                          className="shrink-0 inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl border border-black/[0.08] dark:border-white/[0.1] bg-[#18181b] hover:bg-[#27272a] dark:bg-white dark:hover:bg-[#f4f4f5] text-xs font-medium text-white dark:text-[#09090b] disabled:opacity-40 disabled:pointer-events-none active:scale-[0.98] transition-[transform,background-color] duration-150 cursor-pointer"
                        >
                          <BarChart3 className="w-3.5 h-3.5" />
                          <span>
                            {isTrackingLink
                              ? 'Enabling...'
                              : trackedUrl
                              ? 'Tracking active'
                              : 'Track scans'}
                          </span>
                        </button>
                      </div>

                      {trackError && (
                        <p className="text-xs text-red-600 dark:text-red-400">{trackError}</p>
                      )}

                      {trackedUrl && (
                        <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-600/20 bg-emerald-500/[0.06] px-3.5 py-2.5 text-xs">
                          <div className="min-w-0">
                            <span className="inline-flex items-center gap-1 text-[#71717a] dark:text-[#a1a1aa] text-[11px]">
                              {trackedHasPassword && <Lock className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />}
                              {trackedHasPassword ? 'Protected & tracked link' : 'Tracked dynamic link'}
                            </span>
                            <span className="font-mono text-[#18181b] dark:text-[#fafafa] truncate block">
                              {trackedUrl}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={handleCopyTrackedUrl}
                            className="shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-black/[0.08] dark:border-white/[0.1] bg-white dark:bg-[#111114] text-xs font-medium text-[#18181b] dark:text-[#fafafa] active:scale-[0.98] transition-[transform,background-color] duration-150 cursor-pointer"
                          >
                            {copiedTracked ? (
                              <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                            {copiedTracked ? 'Copied' : 'Copy'}
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {contentType === 'wifi' && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label htmlFor="wifi-ssid" className={labelClass}>
                          Network name
                        </label>
                        <input
                          id="wifi-ssid"
                          type="text"
                          className={inputClass}
                          value={wifiSsid}
                          onChange={(e) => setWifiSsid(e.target.value)}
                          placeholder="Office_WiFi"
                        />
                      </div>
                      <div>
                        <label htmlFor="wifi-pass" className={labelClass}>
                          Password
                        </label>
                        <input
                          id="wifi-pass"
                          type="password"
                          className={inputClass}
                          value={wifiPassword}
                          onChange={(e) => setWifiPassword(e.target.value)}
                          placeholder="Network password"
                          disabled={wifiEncryption === 'nopass'}
                        />
                      </div>
                    </div>

                    <div>
                      <span className={labelClass}>Security</span>
                      <SegmentedControl<'WPA' | 'WEP' | 'nopass'>
                        value={wifiEncryption}
                        onChange={setWifiEncryption}
                        options={[
                          { value: 'WPA', label: 'WPA / WPA2' },
                          { value: 'WEP', label: 'WEP' },
                          { value: 'nopass', label: 'No password' },
                        ]}
                      />
                    </div>
                  </div>
                )}

                {contentType === 'vcard' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="vcard-first" className={labelClass}>
                        First name
                      </label>
                      <input
                        id="vcard-first"
                        type="text"
                        className={inputClass}
                        value={vcardFirst}
                        onChange={(e) => setVcardFirst(e.target.value)}
                        placeholder="Jane"
                      />
                    </div>
                    <div>
                      <label htmlFor="vcard-last" className={labelClass}>
                        Last name
                      </label>
                      <input
                        id="vcard-last"
                        type="text"
                        className={inputClass}
                        value={vcardLast}
                        onChange={(e) => setVcardLast(e.target.value)}
                        placeholder="Doe"
                      />
                    </div>
                    <div>
                      <label htmlFor="vcard-mobile" className={labelClass}>
                        Phone
                      </label>
                      <input
                        id="vcard-mobile"
                        type="tel"
                        className={inputClass}
                        value={vcardMobile}
                        onChange={(e) => setVcardMobile(e.target.value)}
                        placeholder="+1 555 0192"
                      />
                    </div>
                    <div>
                      <label htmlFor="vcard-email" className={labelClass}>
                        Email
                      </label>
                      <input
                        id="vcard-email"
                        type="email"
                        className={inputClass}
                        value={vcardEmail}
                        onChange={(e) => setVcardEmail(e.target.value)}
                        placeholder="jane@company.com"
                      />
                    </div>
                    <div>
                      <label htmlFor="vcard-org" className={labelClass}>
                        Organization
                      </label>
                      <input
                        id="vcard-org"
                        type="text"
                        className={inputClass}
                        value={vcardOrg}
                        onChange={(e) => setVcardOrg(e.target.value)}
                        placeholder="Acme Studio"
                      />
                    </div>
                    <div>
                      <label htmlFor="vcard-web" className={labelClass}>
                        Website
                      </label>
                      <input
                        id="vcard-web"
                        type="text"
                        className={inputClass}
                        value={vcardWeb}
                        onChange={(e) => setVcardWeb(e.target.value)}
                        placeholder="https://company.com"
                      />
                    </div>
                  </div>
                )}

                {contentType === 'text' && (
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label htmlFor="qr-text-input" className="text-xs font-medium text-[#71717a] dark:text-[#a1a1aa]">
                        Text
                      </label>
                      <span className="text-xs text-[#71717a] dark:text-[#a1a1aa] tabular-nums">
                        {textInput.length} characters
                      </span>
                    </div>
                    <textarea
                      id="qr-text-input"
                      rows={4}
                      className={`${inputClass} resize-none`}
                      value={textInput}
                      onChange={(e) => setTextInput(e.target.value)}
                      placeholder="Enter text to encode..."
                    />
                  </div>
                )}
              </div>
            )}

            {/* TAB 2: STYLE */}
            {customizeTab === 'style' && (
              <div className="space-y-6">
                {/* Color Presets */}
                <div>
                  <span className={labelClass}>Presets</span>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {COLOR_PRESETS.map((preset) => {
                      const active =
                        !useGradient &&
                        fgColor.toLowerCase() === preset.fg &&
                        bgColor.toLowerCase() === preset.bg;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => {
                            setUseGradient(false);
                            setFgColor(preset.fg);
                            setBgColor(preset.bg);
                          }}
                          className={`flex items-center gap-2.5 px-3 py-2 rounded-xl border text-left text-xs font-medium active:scale-[0.98] transition-[transform,background-color,border-color,color] duration-150 cursor-pointer ${
                            active
                              ? 'border-[#18181b] dark:border-white bg-black/[0.04] dark:bg-white/[0.08] text-[#18181b] dark:text-[#fafafa]'
                              : 'border-black/[0.06] dark:border-white/[0.08] hover:bg-black/[0.02] dark:hover:bg-white/[0.04] text-[#18181b] dark:text-[#fafafa]'
                          }`}
                        >
                          <span
                            className="w-5 h-5 rounded-md border border-black/15 dark:border-white/20 flex items-center justify-center shrink-0"
                            style={{ backgroundColor: preset.bg }}
                          >
                            <span
                              className="w-2.5 h-2.5 rounded-sm"
                              style={{ backgroundColor: preset.fg }}
                            />
                          </span>
                          <span className="truncate">{preset.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Custom Colors & Contrast */}
                <div className="pt-5 border-t border-black/[0.06] dark:border-white/[0.08] space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-[#18181b] dark:text-[#fafafa]">
                      Colors
                    </span>
                    <span
                      className={`text-xs font-medium tabular-nums ${
                        isLowContrast
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-[#71717a] dark:text-[#a1a1aa]'
                      }`}
                    >
                      Contrast {minContrast.toFixed(1)}:1
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="fg-color" className={labelClass}>
                        {useGradient ? 'Color start' : 'QR color'}
                      </label>
                      <div className="flex items-center gap-2 rounded-xl border border-black/[0.08] dark:border-white/[0.1] bg-[#fafafa] dark:bg-[#09090b] px-2.5 py-1.5">
                        <input
                          id="fg-color"
                          type="color"
                          value={fgColor}
                          onChange={(e) => setFgColor(e.target.value)}
                          className="w-7 h-7 rounded-md bg-transparent border-0 cursor-pointer shrink-0"
                        />
                        <input
                          type="text"
                          value={fgColor}
                          onChange={(e) => {
                            const val = e.target.value;
                            if (/^#[0-9a-fA-F]{0,6}$/.test(val)) setFgColor(val);
                          }}
                          className="w-full bg-transparent text-xs font-mono tabular-nums uppercase text-[#18181b] dark:text-[#fafafa] focus:outline-none"
                        />
                      </div>
                    </div>

                    <div>
                      <label htmlFor="bg-color" className={labelClass}>
                        Background
                      </label>
                      <div className="flex items-center gap-2 rounded-xl border border-black/[0.08] dark:border-white/[0.1] bg-[#fafafa] dark:bg-[#09090b] px-2.5 py-1.5">
                        <input
                          id="bg-color"
                          type="color"
                          value={bgColor}
                          onChange={(e) => setBgColor(e.target.value)}
                          className="w-7 h-7 rounded-md bg-transparent border-0 cursor-pointer shrink-0"
                        />
                        <input
                          type="text"
                          value={bgColor}
                          onChange={(e) => {
                            const val = e.target.value;
                            if (/^#[0-9a-fA-F]{0,6}$/.test(val)) setBgColor(val);
                          }}
                          className="w-full bg-transparent text-xs font-mono tabular-nums uppercase text-[#18181b] dark:text-[#fafafa] focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Gradient toggle */}
                  <div className="space-y-3">
                    <label className="inline-flex items-center gap-2.5 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={useGradient}
                        onChange={(e) => setUseGradient(e.target.checked)}
                        className="w-4 h-4 rounded accent-[#18181b] dark:accent-white"
                      />
                      <span className="text-xs font-medium text-[#18181b] dark:text-[#fafafa]">
                        Two-color gradient
                      </span>
                    </label>

                    {useGradient && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                        <div>
                          <label htmlFor="fg-color-2" className={labelClass}>
                            Color end
                          </label>
                          <div className="flex items-center gap-2 rounded-xl border border-black/[0.08] dark:border-white/[0.1] bg-[#fafafa] dark:bg-[#09090b] px-2.5 py-1.5">
                            <input
                              id="fg-color-2"
                              type="color"
                              value={fgColor2}
                              onChange={(e) => setFgColor2(e.target.value)}
                              className="w-7 h-7 rounded-md bg-transparent border-0 cursor-pointer shrink-0"
                            />
                            <span className="text-xs font-mono tabular-nums uppercase text-[#18181b] dark:text-[#fafafa]">
                              {fgColor2}
                            </span>
                          </div>
                        </div>

                        <div>
                          <div className="flex items-center justify-between mb-1.5">
                            <label htmlFor="gradient-angle" className="text-xs font-medium text-[#71717a] dark:text-[#a1a1aa]">
                              Angle
                            </label>
                            <span className="text-xs font-mono tabular-nums text-[#18181b] dark:text-[#fafafa]">
                              {gradientAngle}&deg;
                            </span>
                          </div>
                          <input
                            id="gradient-angle"
                            type="range"
                            min={0}
                            max={360}
                            value={gradientAngle}
                            onChange={(e) => setGradientAngle(Number(e.target.value))}
                            className="w-full h-1.5 bg-black/10 dark:bg-white/10 rounded-lg appearance-none cursor-pointer accent-[#18181b] dark:accent-white mt-2.5"
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Custom corner colors */}
                  <div className="space-y-3">
                    <label className="inline-flex items-center gap-2.5 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={customEyeColors}
                        onChange={(e) => setCustomEyeColors(e.target.checked)}
                        className="w-4 h-4 rounded accent-[#18181b] dark:accent-white"
                      />
                      <span className="text-xs font-medium text-[#18181b] dark:text-[#fafafa]">
                        Separate corner colors
                      </span>
                    </label>

                    {customEyeColors && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                        <div>
                          <label htmlFor="eye-frame-color" className={labelClass}>
                            Corner frame
                          </label>
                          <div className="flex items-center gap-2 rounded-xl border border-black/[0.08] dark:border-white/[0.1] bg-[#fafafa] dark:bg-[#09090b] px-2.5 py-1.5">
                            <input
                              id="eye-frame-color"
                              type="color"
                              value={eyeFrameColor}
                              onChange={(e) => setEyeFrameColor(e.target.value)}
                              className="w-7 h-7 rounded-md bg-transparent border-0 cursor-pointer shrink-0"
                            />
                            <span className="text-xs font-mono tabular-nums uppercase text-[#18181b] dark:text-[#fafafa]">
                              {eyeFrameColor}
                            </span>
                          </div>
                        </div>
                        <div>
                          <label htmlFor="eye-ball-color" className={labelClass}>
                            Corner center
                          </label>
                          <div className="flex items-center gap-2 rounded-xl border border-black/[0.08] dark:border-white/[0.1] bg-[#fafafa] dark:bg-[#09090b] px-2.5 py-1.5">
                            <input
                              id="eye-ball-color"
                              type="color"
                              value={eyeBallColor}
                              onChange={(e) => setEyeBallColor(e.target.value)}
                              className="w-7 h-7 rounded-md bg-transparent border-0 cursor-pointer shrink-0"
                            />
                            <span className="text-xs font-mono tabular-nums uppercase text-[#18181b] dark:text-[#fafafa]">
                              {eyeBallColor}
                            </span>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Pattern & Corner style */}
                <div className="pt-5 border-t border-black/[0.06] dark:border-white/[0.08] space-y-4">
                  <div>
                    <span className={labelClass}>Dot style</span>
                    <div className="grid grid-cols-5 gap-2">
                      {DOT_PATTERNS.map((pat) => {
                        const active = dotType === pat.id;
                        return (
                          <button
                            key={pat.id}
                            type="button"
                            onClick={() => setDotType(pat.id)}
                            className={`px-2 py-2.5 rounded-xl border text-xs font-medium active:scale-[0.98] transition-[transform,background-color,border-color,color] duration-150 cursor-pointer ${
                              active
                                ? 'border-[#18181b] dark:border-white bg-black/[0.04] dark:bg-white/[0.08] text-[#18181b] dark:text-[#fafafa]'
                                : 'border-black/[0.06] dark:border-white/[0.08] text-[#71717a] dark:text-[#a1a1aa] hover:text-[#18181b] dark:hover:text-[#fafafa]'
                            }`}
                          >
                            {pat.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <span className={labelClass}>Corner frame</span>
                      <div className="grid grid-cols-3 gap-2">
                        {CORNER_FRAMES.map((cf) => {
                          const active = cornerSquareType === cf.id;
                          return (
                            <button
                              key={cf.id}
                              type="button"
                              onClick={() => setCornerSquareType(cf.id)}
                              className={`py-2 px-2 rounded-xl border text-xs font-medium active:scale-[0.98] transition-[transform,background-color,border-color,color] duration-150 cursor-pointer ${
                                active
                                  ? 'border-[#18181b] dark:border-white bg-black/[0.04] dark:bg-white/[0.08] text-[#18181b] dark:text-[#fafafa]'
                                  : 'border-black/[0.06] dark:border-white/[0.08] text-[#71717a] dark:text-[#a1a1aa] hover:text-[#18181b] dark:hover:text-[#fafafa]'
                              }`}
                            >
                              {cf.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div>
                      <span className={labelClass}>Corner center</span>
                      <div className="grid grid-cols-2 gap-2">
                        {CORNER_DOTS.map((cd) => {
                          const active = cornerDotType === cd.id;
                          return (
                            <button
                              key={cd.id}
                              type="button"
                              onClick={() => setCornerDotType(cd.id)}
                              className={`py-2 px-2 rounded-xl border text-xs font-medium active:scale-[0.98] transition-[transform,background-color,border-color,color] duration-150 cursor-pointer ${
                                active
                                  ? 'border-[#18181b] dark:border-white bg-black/[0.04] dark:bg-white/[0.08] text-[#18181b] dark:text-[#fafafa]'
                                  : 'border-black/[0.06] dark:border-white/[0.08] text-[#71717a] dark:text-[#a1a1aa] hover:text-[#18181b] dark:hover:text-[#fafafa]'
                              }`}
                            >
                              {cd.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Error correction */}
                <div className="pt-5 border-t border-black/[0.06] dark:border-white/[0.08]">
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-xs font-medium text-[#71717a] dark:text-[#a1a1aa]">
                      Error correction
                    </span>
                    <span className="text-[11px] text-[#71717a] dark:text-[#a1a1aa]">
                      {ERROR_LEVELS.find((l) => l.value === errorCorrectionLevel)?.hint}
                    </span>
                  </div>
                  <div className="grid grid-cols-4 gap-2">
                    {ERROR_LEVELS.map((lvl) => {
                      const active = errorCorrectionLevel === lvl.value;
                      return (
                        <button
                          key={lvl.value}
                          type="button"
                          onClick={() => setErrorCorrectionLevel(lvl.value)}
                          className={`py-2 px-2 rounded-xl border text-xs font-medium tabular-nums active:scale-[0.98] transition-[transform,background-color,border-color,color] duration-150 cursor-pointer ${
                            active
                              ? 'border-[#18181b] dark:border-white bg-black/[0.04] dark:bg-white/[0.08] text-[#18181b] dark:text-[#fafafa]'
                              : 'border-black/[0.06] dark:border-white/[0.08] text-[#71717a] dark:text-[#a1a1aa] hover:text-[#18181b] dark:hover:text-[#fafafa]'
                          }`}
                        >
                          {lvl.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* TAB 3: FRAME */}
            {customizeTab === 'frame' && (
              <div className="space-y-5">
                <div>
                  <span className={labelClass}>Frame style</span>
                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5">
                    {FRAME_OPTIONS.map((frame) => {
                      const active = frameType === frame.id;
                      return (
                        <button
                          key={frame.id}
                          type="button"
                          onClick={() => setFrameType(frame.id)}
                          className={`flex flex-col items-center justify-center gap-2 py-3 px-2 rounded-xl border active:scale-[0.98] transition-[transform,background-color,border-color,color] duration-150 cursor-pointer ${
                            active
                              ? 'border-[#18181b] dark:border-white bg-black/[0.04] dark:bg-white/[0.08] text-[#18181b] dark:text-[#fafafa]'
                              : 'border-black/[0.06] dark:border-white/[0.08] text-[#71717a] dark:text-[#a1a1aa] hover:text-[#18181b] dark:hover:text-[#fafafa]'
                          }`}
                        >
                          <FrameThumbnail id={frame.id} />
                          <span className="text-[11px] font-medium">{frame.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {frameType !== 'none' && (
                  <div className="pt-5 border-t border-black/[0.06] dark:border-white/[0.08]">
                    <div className="flex items-center justify-between mb-1.5">
                      <label htmlFor="frame-label" className="text-xs font-medium text-[#71717a] dark:text-[#a1a1aa]">
                        Frame label
                      </label>
                      <span className="text-xs text-[#71717a] dark:text-[#a1a1aa] tabular-nums">
                        {frameText.length}/25
                      </span>
                    </div>
                    <input
                      id="frame-label"
                      type="text"
                      maxLength={25}
                      value={frameText}
                      onChange={(e) => setFrameText(e.target.value)}
                      placeholder="SCAN ME"
                      className={inputClass}
                    />
                  </div>
                )}
              </div>
            )}

            {/* TAB 4: LOGO */}
            {customizeTab === 'logo' && (
              <div className="space-y-5">
                {!logoBase64 ? (
                  <label className="flex flex-col items-center justify-center p-8 rounded-xl border border-dashed border-black/15 dark:border-white/15 hover:border-black/30 dark:hover:border-white/30 bg-[#fafafa] dark:bg-[#09090b] cursor-pointer transition-colors duration-150">
                    <Upload className="w-5 h-5 text-[#71717a] dark:text-[#a1a1aa] mb-2" />
                    <span className="text-sm font-medium text-[#18181b] dark:text-[#fafafa]">
                      Upload center logo
                    </span>
                    <span className="text-xs text-[#71717a] dark:text-[#a1a1aa] mt-1">
                      PNG, JPG, or SVG up to 2 MB
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleLogoUpload}
                      className="hidden"
                    />
                  </label>
                ) : (
                  <div className="space-y-5">
                    <div className="flex items-center justify-between p-2.5 rounded-2xl border border-black/[0.06] dark:border-white/[0.08] bg-[#fafafa] dark:bg-[#09090b]">
                      <div className="flex items-center gap-3">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={logoBase64}
                          alt="Uploaded logo"
                          className="w-10 h-10 rounded-md object-contain bg-white border border-black/[0.06]"
                        />
                        <div>
                          <p className="text-xs font-medium text-[#18181b] dark:text-[#fafafa]">
                            Logo added
                          </p>
                          <p className="text-[11px] text-[#71717a] dark:text-[#a1a1aa]">
                            Error correction set to H (<span className="tabular-nums">30%</span>)
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setLogoBase64(null);
                          showToast('Logo removed.', 'neutral');
                        }}
                        className="p-2 rounded-lg text-[#71717a] hover:text-red-600 dark:text-[#a1a1aa] dark:hover:text-red-400 hover:bg-black/[0.04] dark:hover:bg-white/[0.06] active:scale-[0.98] transition-[transform,background-color,color] duration-150 cursor-pointer"
                        aria-label="Remove logo"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label htmlFor="logo-scale" className="text-xs font-medium text-[#71717a] dark:text-[#a1a1aa]">
                          Logo size
                        </label>
                        <span className="text-xs font-mono tabular-nums text-[#18181b] dark:text-[#fafafa]">
                          {Math.round(logoScale * 100)}%
                        </span>
                      </div>
                      <input
                        id="logo-scale"
                        type="range"
                        min={0.08}
                        max={0.2}
                        step={0.01}
                        value={logoScale}
                        onChange={(e) => setLogoScale(Number(e.target.value))}
                        className="w-full h-1.5 bg-black/10 dark:bg-white/10 rounded-lg appearance-none cursor-pointer accent-[#18181b] dark:accent-white"
                      />
                      <p className="text-[11px] text-[#71717a] dark:text-[#a1a1aa] mt-1.5">
                        Max <span className="tabular-nums">20%</span> so cameras can still scan it.
                      </p>
                    </div>

                    <label className="inline-flex items-center gap-2.5 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={hideLogoBackground}
                        onChange={(e) => setHideLogoBackground(e.target.checked)}
                        className="w-4 h-4 rounded accent-[#18181b] dark:accent-white"
                      />
                      <span className="text-xs font-medium text-[#18181b] dark:text-[#fafafa]">
                        Clear dots behind logo
                      </span>
                    </label>
                  </div>
                )}
              </div>
            )}
          </div>
        </section>

        {/* Right: Sticky Preview & Export (5 cols) */}
        <aside className="lg:col-span-5 lg:sticky lg:top-20 space-y-4">
          <CardSpotlight className="rounded-[20px] p-3 bg-white dark:bg-[#111114]">
            <div className="rounded-lg bg-[#fafafa] dark:bg-[#09090b] border border-black/[0.06] dark:border-white/[0.08] min-h-[300px] flex items-center justify-center p-6">
              <div
                ref={frameRef}
                className="flex flex-col items-center justify-center p-2"
              >
                {renderFramedQr()}
              </div>
            </div>

            {isLowContrast && (
              <div className="mt-3 rounded-lg border border-amber-500/30 bg-amber-500/[0.08] px-3 py-2.5 flex items-start gap-2.5 text-xs">
                <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <p className="text-[#18181b] dark:text-[#fafafa] leading-relaxed">
                  Low contrast (<span className="tabular-nums font-medium">{minContrast.toFixed(1)}:1</span>).
                  Darken the foreground or lighten the background so cameras can read it reliably.
                </p>
              </div>
            )}

            <div className="mt-4 pt-4 border-t border-black/[0.06] dark:border-white/[0.08] space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-[#71717a] dark:text-[#a1a1aa]">
                  Image size
                </span>
                <SegmentedControl<ExportResolution>
                  value={exportSize}
                  onChange={setExportSize}
                  options={[
                    { value: '512', label: '512px' },
                    { value: '1024', label: '1024px' },
                    { value: '2048', label: '2048px' },
                  ]}
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <ShimmerButton
                  type="button"
                  onClick={() => handleDownloadStandalone('png')}
                  disabled={isExporting}
                  className="w-full justify-center rounded-lg"
                >
                  <Download className="w-4 h-4" />
                  Download PNG
                </ShimmerButton>

                <button
                  type="button"
                  onClick={handleCopyImage}
                  disabled={isExporting}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-black/[0.08] dark:border-white/[0.1] bg-[#fafafa] hover:bg-black/[0.04] dark:bg-[#09090b] dark:hover:bg-white/[0.06] text-xs font-medium text-[#18181b] dark:text-[#fafafa] disabled:opacity-50 active:scale-[0.98] transition-[transform,background-color] duration-150 cursor-pointer"
                >
                  {copiedImage ? (
                    <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <Copy className="w-4 h-4" />
                  )}
                  {copiedImage ? 'Copied' : 'Copy image'}
                </button>
              </div>

              <button
                type="button"
                onClick={() => handleDownloadStandalone('svg')}
                disabled={isExporting}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-black/[0.08] dark:border-white/[0.1] bg-transparent hover:bg-black/[0.03] dark:hover:bg-white/[0.04] text-xs font-medium text-[#18181b] dark:text-[#fafafa] disabled:opacity-50 active:scale-[0.98] transition-[transform,background-color] duration-150 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Download SVG
              </button>

              {frameType !== 'none' && (
                <div className="pt-3 border-t border-black/[0.06] dark:border-white/[0.08] grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => handleDownloadFramed('png')}
                    disabled={isExporting}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-black/[0.08] dark:border-white/[0.1] bg-[#fafafa] hover:bg-black/[0.04] dark:bg-[#09090b] dark:hover:bg-white/[0.06] text-xs font-medium text-[#18181b] dark:text-[#fafafa] disabled:opacity-50 active:scale-[0.98] transition-[transform,background-color] duration-150 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Framed PNG
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDownloadFramed('jpeg')}
                    disabled={isExporting}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-black/[0.08] dark:border-white/[0.1] bg-[#fafafa] hover:bg-black/[0.04] dark:bg-[#09090b] dark:hover:bg-white/[0.06] text-xs font-medium text-[#18181b] dark:text-[#fafafa] disabled:opacity-50 active:scale-[0.98] transition-[transform,background-color] duration-150 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Framed JPEG
                  </button>
                </div>
              )}
            </div>
          </CardSpotlight>
        </aside>
      </div>
    </div>
  );
}
