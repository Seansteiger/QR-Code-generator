import { NextResponse } from 'next/server';
import QRCode, { QRCodeErrorCorrectionLevel } from 'qrcode';
import { isSafeHttpUrl } from '@/lib/url';
import {
  createTrackedLink,
  getRequestOrigin,
  isApiAuthorized,
  LinkSummary,
} from '@/lib/analytics';

export const dynamic = 'force-dynamic';

type QrFormat = 'png' | 'svg' | 'dataurl';

interface QrParamsInput {
  url: unknown;
  format: unknown;
  size: unknown;
  margin: unknown;
  ec: unknown;
  fg: unknown;
  bg: unknown;
  json: unknown;
  track: unknown;
  customSlug: unknown;
  password: unknown;
  label: unknown;
  tags: unknown;
  source: unknown;
  expiresAt: unknown;
}

const VALID_EC_LEVELS = new Set(['L', 'M', 'Q', 'H']);

function clampInt(value: unknown, fallback: number, min: number, max: number): number {
  const num = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : NaN;
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, Math.round(num)));
}

function parseBooleanFlag(value: unknown): boolean {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'string') {
    const lower = value.trim().toLowerCase();
    return lower === 'true' || lower === '1' || lower === 'yes';
  }
  return false;
}

function parseFormat(value: unknown): QrFormat {
  if (typeof value === 'string') {
    const lower = value.trim().toLowerCase();
    if (lower === 'svg' || lower === 'dataurl' || lower === 'png') {
      return lower;
    }
  }
  return 'png';
}

function parseErrorCorrection(value: unknown): QRCodeErrorCorrectionLevel {
  if (typeof value === 'string') {
    const upper = value.trim().toUpperCase();
    if (VALID_EC_LEVELS.has(upper)) {
      return upper as QRCodeErrorCorrectionLevel;
    }
  }
  return 'M';
}

function parseHexColor(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed) || /^#[0-9a-fA-F]{3}$/.test(trimmed)) {
    return trimmed;
  }
  if (/^#[0-9a-fA-F]{8}$/.test(trimmed)) {
    return trimmed;
  }
  return fallback;
}

async function handleQrRequest(req: Request, input: QrParamsInput): Promise<Response> {
  if (!isSafeHttpUrl(input.url)) {
    return NextResponse.json(
      { error: 'Invalid URL provided. Only http and https links are supported.' },
      { status: 400 }
    );
  }

  const normalizedUrl = input.url.trim();
  const format = parseFormat(input.format);
  const wantJson = parseBooleanFlag(input.json) || format === 'dataurl';
  const size = clampInt(input.size, 512, 128, 2048);
  const margin = clampInt(input.margin, 2, 0, 10);
  const ec = parseErrorCorrection(input.ec);
  const dark = parseHexColor(input.fg, '#18181b');
  const light = parseHexColor(input.bg, '#ffffff');
  const track = parseBooleanFlag(input.track);

  const origin = getRequestOrigin(req);
  let targetUrl = normalizedUrl;
  let trackedLink: LinkSummary | undefined;

  if (track) {
    if (!isApiAuthorized(req)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const result = await createTrackedLink({
      url: normalizedUrl,
      customSlug: input.customSlug,
      password: input.password,
      label: input.label,
      tags: input.tags,
      source: input.source,
      expiresAt: input.expiresAt,
      defaultSource: 'qr',
      origin,
    });

    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    trackedLink = result.summary;
    targetUrl = trackedLink.shortUrl;
  }

  const qrOptions = {
    width: size,
    margin,
    errorCorrectionLevel: ec,
    color: { dark, light },
  };

  if (wantJson) {
    if (format === 'svg') {
      const svg = await QRCode.toString(targetUrl, { ...qrOptions, type: 'svg' });
      return NextResponse.json({
        ok: true,
        format: 'svg',
        targetUrl,
        svg,
        ...(trackedLink ? { link: trackedLink } : {}),
      });
    }

    const dataUrl = await QRCode.toDataURL(targetUrl, { ...qrOptions, type: 'image/png' });
    return NextResponse.json({
      ok: true,
      format: 'dataurl',
      targetUrl,
      dataUrl,
      ...(trackedLink ? { link: trackedLink } : {}),
    });
  }

  const extraHeaders: Record<string, string> = {
    'Cache-Control': 'no-store',
    ...(trackedLink
      ? {
          'X-GenQR-Short-Url': trackedLink.shortUrl,
          'X-GenQR-Slug': trackedLink.slug,
        }
      : {}),
  };

  if (format === 'svg') {
    const svg = await QRCode.toString(targetUrl, { ...qrOptions, type: 'svg' });
    return new NextResponse(svg, {
      status: 200,
      headers: {
        'Content-Type': 'image/svg+xml; charset=utf-8',
        ...extraHeaders,
      },
    });
  }

  const buffer = await QRCode.toBuffer(targetUrl, { ...qrOptions, type: 'png' });
  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      'Content-Type': 'image/png',
      ...extraHeaders,
    },
  });
}

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    return await handleQrRequest(req, {
      url: searchParams.get('url'),
      format: searchParams.get('format'),
      size: searchParams.get('size'),
      margin: searchParams.get('margin'),
      ec: searchParams.get('ec') ?? searchParams.get('errorCorrectionLevel'),
      fg: searchParams.get('fg') ?? searchParams.get('dark'),
      bg: searchParams.get('bg') ?? searchParams.get('light'),
      json: searchParams.get('json'),
      track: searchParams.get('track'),
      customSlug: searchParams.get('customSlug') ?? searchParams.get('slug'),
      password: searchParams.get('password'),
      label: searchParams.get('label'),
      tags: searchParams.get('tags'),
      source: searchParams.get('source'),
      expiresAt: searchParams.get('expiresAt'),
    });
  } catch (error) {
    console.error('QR GET error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const data = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
    return await handleQrRequest(req, {
      url: data.url,
      format: data.format,
      size: data.size,
      margin: data.margin,
      ec: data.ec ?? data.errorCorrectionLevel,
      fg: data.fg ?? data.dark,
      bg: data.bg ?? data.light,
      json: data.json,
      track: data.track,
      customSlug: data.customSlug ?? data.slug,
      password: data.password,
      label: data.label,
      tags: data.tags,
      source: data.source,
      expiresAt: data.expiresAt,
    });
  } catch (error) {
    console.error('QR POST error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
