import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { nanoid } from 'nanoid';
import { addUrl, LinkSource, ScanEvent, ScanMeta, URLEntry } from '@/lib/db';
import { isSafeHttpUrl } from '@/lib/url';

export interface ParsedUserAgent {
  device: ScanEvent['device'];
  os: ScanEvent['os'];
  browser: ScanEvent['browser'];
}

export interface LinkSummary {
  slug: string;
  originalUrl: string;
  shortUrl: string;
  label: string | null;
  tags: string[];
  source: LinkSource;
  createdAt: string;
  expiresAt: string | null;
  isActive: boolean;
  hasPassword: boolean;
  hasBeenUsed: boolean;
  clicks: number;
  uniqueClicks: number;
  firstScannedAt: string | null;
  lastScannedAt: string | null;
}

export interface DailyScanPoint {
  date: string;
  scans: number;
  unique: number;
}

export interface BreakdownItem {
  name: string;
  count: number;
}

export interface LinkAnalytics {
  dailyScans: DailyScanPoint[];
  devices: BreakdownItem[];
  operatingSystems: BreakdownItem[];
  browsers: BreakdownItem[];
  countries: BreakdownItem[];
  referrers: BreakdownItem[];
  recentScans: ScanEvent[];
}

const BOT_PATTERN =
  /bot|crawler|spider|slurp|curl|wget|python-requests|httpclient|axios|postman|insomnia|headless|lighthouse|whatsapp|telegrambot|discordbot|slackbot|facebookexternalhit|twitterbot|linkedinbot|embedly|quora link preview|showyoubot|outbrain|pinterest|vkshare|w3c_validator/i;

export function parseUserAgent(userAgent: string | null | undefined): ParsedUserAgent {
  const ua = userAgent?.trim() ?? '';
  if (!ua) {
    return { device: 'desktop', os: 'Other', browser: 'Other' };
  }

  let device: ScanEvent['device'] = 'desktop';
  if (BOT_PATTERN.test(ua)) {
    device = 'bot';
  } else if (/ipad|tablet|playbook|silk|(android(?!.*mobile))/i.test(ua)) {
    device = 'tablet';
  } else if (/mobile|iphone|ipod|blackberry|opera mini|iemobile|wpdesktop|windows phone|webos|android/i.test(ua)) {
    device = 'mobile';
  }

  let os: ScanEvent['os'] = 'Other';
  if (/iphone|ipad|ipod/i.test(ua)) {
    os = 'iOS';
  } else if (/android/i.test(ua)) {
    os = 'Android';
  } else if (/windows|win32|win64/i.test(ua)) {
    os = 'Windows';
  } else if (/macintosh|mac os x|macos/i.test(ua)) {
    os = 'macOS';
  } else if (/linux|x11|ubuntu|fedora|debian/i.test(ua)) {
    os = 'Linux';
  }

  let browser: ScanEvent['browser'] = 'Other';
  if (/edg|edge|edga|edgios/i.test(ua)) {
    browser = 'Edge';
  } else if (/firefox|fxios/i.test(ua)) {
    browser = 'Firefox';
  } else if (/chrome|crios|chromium/i.test(ua)) {
    browser = 'Chrome';
  } else if (/safari/i.test(ua)) {
    browser = 'Safari';
  }

  return { device, os, browser };
}

export function parseReferer(referer: string | null | undefined): string {
  const raw = referer?.trim();
  if (!raw) return 'Direct / QR Scan';

  try {
    const parsed = new URL(raw);
    return parsed.hostname || 'Direct / QR Scan';
  } catch {
    return 'Direct / QR Scan';
  }
}

export function computeVisitorHash(dateKey: string, ip: string, ua: string): string {
  return crypto
    .createHash('sha256')
    .update(`${dateKey}|${ip}|${ua}`)
    .digest('hex')
    .slice(0, 12);
}

function safeDecodeHeader(value: string | null): string | undefined {
  if (!value) return undefined;
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  try {
    return decodeURIComponent(trimmed);
  } catch {
    return trimmed;
  }
}

export function buildScanMeta(headers: Headers): ScanMeta {
  const ua = headers.get('user-agent') ?? '';
  const forwardedFor = headers.get('x-forwarded-for');
  const firstForwardedIp = forwardedFor?.split(',')[0]?.trim();
  const ip = firstForwardedIp || headers.get('x-real-ip')?.trim() || 'unknown';
  const dateKey = new Date().toISOString().slice(0, 10);

  const parsedUa = parseUserAgent(ua);
  const referer = parseReferer(headers.get('referer'));
  const country = safeDecodeHeader(headers.get('x-vercel-ip-country')) ?? 'Unknown';
  const city = safeDecodeHeader(headers.get('x-vercel-ip-city'));
  const region = safeDecodeHeader(headers.get('x-vercel-ip-country-region'));

  return {
    device: parsedUa.device,
    os: parsedUa.os,
    browser: parsedUa.browser,
    country,
    ...(city ? { city } : {}),
    ...(region ? { region } : {}),
    referer,
    visitorHash: computeVisitorHash(dateKey, ip, ua),
  };
}

export function buildLinkSummary(entry: URLEntry, origin: string): LinkSummary {
  const cleanOrigin = origin.replace(/\/+$/, '');
  const clicks = entry.clicks || 0;
  const uniqueClicks = entry.uniqueClicks ?? clicks;

  return {
    slug: entry.slug,
    originalUrl: entry.originalUrl,
    shortUrl: `${cleanOrigin}/${entry.slug}`,
    label: entry.label ?? null,
    tags: entry.tags ?? [],
    source: entry.source ?? 'web',
    createdAt: entry.createdAt,
    expiresAt: entry.expiresAt ?? null,
    isActive: entry.isActive ?? true,
    hasPassword: Boolean(entry.passwordHash),
    hasBeenUsed: clicks > 0,
    clicks,
    uniqueClicks,
    firstScannedAt: entry.firstScannedAt || null,
    lastScannedAt: entry.lastScannedAt || null,
  };
}

function aggregateBreakdown(
  scans: ScanEvent[],
  getKey: (scan: ScanEvent) => string
): BreakdownItem[] {
  const counts = new Map<string, number>();
  for (const scan of scans) {
    const key = getKey(scan) || 'Unknown';
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return Array.from(counts.entries())
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

export function buildLinkAnalytics(entry: URLEntry): LinkAnalytics {
  const scans = entry.scans ?? [];

  const today = new Date();
  const dailyMap = new Map<string, DailyScanPoint>();
  for (let offset = 13; offset >= 0; offset--) {
    const d = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() - offset));
    const dateKey = d.toISOString().slice(0, 10);
    dailyMap.set(dateKey, { date: dateKey, scans: 0, unique: 0 });
  }

  for (const scan of scans) {
    const dateKey = scan.timestamp.slice(0, 10);
    const point = dailyMap.get(dateKey);
    if (point) {
      point.scans += 1;
      if (scan.isUnique) {
        point.unique += 1;
      }
    }
  }

  return {
    dailyScans: Array.from(dailyMap.values()),
    devices: aggregateBreakdown(scans, (s) => s.device),
    operatingSystems: aggregateBreakdown(scans, (s) => s.os),
    browsers: aggregateBreakdown(scans, (s) => s.browser),
    countries: aggregateBreakdown(scans, (s) => s.country),
    referrers: aggregateBreakdown(scans, (s) => s.referer),
    recentScans: scans.slice(0, 25),
  };
}

export function getRequestOrigin(req: Request): string {
  const forwardedProto = req.headers.get('x-forwarded-proto')?.split(',')[0]?.trim();
  const forwardedHost = req.headers.get('x-forwarded-host')?.split(',')[0]?.trim();
  if (forwardedProto && forwardedHost) {
    return `${forwardedProto}://${forwardedHost}`;
  }

  const host = req.headers.get('host')?.trim();
  if (host) {
    const proto = forwardedProto || (host.startsWith('localhost') || host.startsWith('127.0.0.1') ? 'http' : 'https');
    return `${proto}://${host}`;
  }

  try {
    return new URL(req.url).origin;
  } catch {
    return 'http://localhost:3000';
  }
}

export function isApiAuthorized(req: Request): boolean {
  const expectedKey = process.env.GENQR_API_KEY?.trim();
  if (!expectedKey) {
    return true;
  }

  const headerKey = req.headers.get('x-api-key')?.trim();
  const authHeader = req.headers.get('authorization')?.trim();
  const bearerKey = authHeader?.toLowerCase().startsWith('bearer ')
    ? authHeader.slice(7).trim()
    : undefined;

  const provided = headerKey || bearerKey;
  if (!provided) {
    return false;
  }

  const expectedBuf = Buffer.from(expectedKey);
  const providedBuf = Buffer.from(provided);
  if (expectedBuf.length !== providedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(expectedBuf, providedBuf);
}

const ALLOWED_SOURCES = new Set<LinkSource>(['web', 'qr', 'api', 'cli', 'mcp']);

export function normalizeLinkSource(value: unknown, fallback: LinkSource = 'web'): LinkSource {
  if (typeof value === 'string') {
    const lower = value.trim().toLowerCase() as LinkSource;
    if (ALLOWED_SOURCES.has(lower)) {
      return lower;
    }
  }
  return fallback;
}

export function normalizeTags(value: unknown): string[] | undefined {
  if (Array.isArray(value)) {
    const cleaned = Array.from(
      new Set(
        value
          .filter((item): item is string => typeof item === 'string')
          .map((item) => item.trim())
          .filter((item) => item.length > 0)
      )
    );
    return cleaned.length > 0 ? cleaned : undefined;
  }

  if (typeof value === 'string') {
    const cleaned = Array.from(
      new Set(
        value
          .split(',')
          .map((item) => item.trim())
          .filter((item) => item.length > 0)
      )
    );
    return cleaned.length > 0 ? cleaned : undefined;
  }

  return undefined;
}

export interface CreateTrackedLinkInput {
  url: unknown;
  customSlug?: unknown;
  password?: unknown;
  label?: unknown;
  tags?: unknown;
  source?: unknown;
  expiresAt?: unknown;
  defaultSource?: LinkSource;
  origin: string;
}

export type CreateTrackedLinkResult =
  | { ok: true; summary: LinkSummary }
  | { ok: false; status: number; error: string };

export async function createTrackedLink(
  input: CreateTrackedLinkInput
): Promise<CreateTrackedLinkResult> {
  if (!isSafeHttpUrl(input.url)) {
    return {
      ok: false,
      status: 400,
      error: 'Invalid URL provided. Only http and https links are supported.',
    };
  }

  const normalizedUrl = input.url.trim();
  let slug = typeof input.customSlug === 'string' ? input.customSlug.trim() : '';

  if (!slug) {
    slug = nanoid(6);
  } else if (!/^[a-zA-Z0-9_-]+$/.test(slug)) {
    return {
      ok: false,
      status: 400,
      error: 'Custom alias can only contain letters, numbers, hyphens, and underscores.',
    };
  }

  let normalizedExpiresAt: string | undefined;
  if (typeof input.expiresAt === 'string' && input.expiresAt.trim().length > 0) {
    const parsedDate = new Date(input.expiresAt.trim());
    if (Number.isNaN(parsedDate.getTime())) {
      return {
        ok: false,
        status: 400,
        error: 'Invalid expiresAt timestamp.',
      };
    }
    normalizedExpiresAt = parsedDate.toISOString();
  }

  let passwordHash: string | undefined;
  if (typeof input.password === 'string' && input.password.trim().length > 0) {
    const salt = await bcrypt.genSalt(10);
    passwordHash = await bcrypt.hash(input.password, salt);
  }

  const normalizedLabel =
    typeof input.label === 'string' && input.label.trim().length > 0
      ? input.label.trim().slice(0, 120)
      : undefined;
  const normalizedTags = normalizeTags(input.tags);

  const entry: URLEntry = {
    originalUrl: normalizedUrl,
    slug,
    createdAt: new Date().toISOString(),
    clicks: 0,
    uniqueClicks: 0,
    isActive: true,
    source: normalizeLinkSource(input.source, input.defaultSource ?? 'web'),
    ...(passwordHash ? { passwordHash } : {}),
    ...(normalizedLabel ? { label: normalizedLabel } : {}),
    ...(normalizedTags ? { tags: normalizedTags } : {}),
    ...(normalizedExpiresAt ? { expiresAt: normalizedExpiresAt } : {}),
  };

  const success = await addUrl(entry);
  if (!success) {
    return {
      ok: false,
      status: 409,
      error: 'That custom alias is already taken.',
    };
  }

  return {
    ok: true,
    summary: buildLinkSummary(entry, input.origin),
  };
}
