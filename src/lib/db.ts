import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import crypto from 'crypto';

const primaryDbPath = path.join(process.cwd(), 'src/data/urls.json');
const fallbackDbPath = path.join(os.tmpdir(), 'genqr-urls.json');

let useFallback = false;
let writeQueue: Promise<void> = Promise.resolve();

export type LinkSource = 'web' | 'qr' | 'api' | 'cli' | 'mcp';

export type StorageMode = 'upstash-redis' | 'local-file';

export interface ScanEvent {
  id: string;
  timestamp: string;
  device: 'mobile' | 'tablet' | 'desktop' | 'bot';
  os: 'iOS' | 'Android' | 'Windows' | 'macOS' | 'Linux' | 'Other';
  browser: 'Safari' | 'Chrome' | 'Firefox' | 'Edge' | 'Other';
  country: string;
  city?: string;
  region?: string;
  referer: string;
  visitorHash: string;
  isUnique: boolean;
}

export interface ScanMeta {
  device: ScanEvent['device'];
  os: ScanEvent['os'];
  browser: ScanEvent['browser'];
  country: string;
  city?: string;
  region?: string;
  referer: string;
  visitorHash: string;
}

export interface URLEntry {
  originalUrl: string;
  slug: string;
  createdAt: string;
  clicks: number;
  uniqueClicks: number;
  passwordHash?: string;
  label?: string;
  tags?: string[];
  source?: LinkSource;
  isActive: boolean;
  expiresAt?: string;
  firstScannedAt?: string;
  lastScannedAt?: string;
  scans?: ScanEvent[];
}

export interface UpdateUrlPatch {
  originalUrl?: string;
  label?: string | null;
  tags?: string[] | null;
  isActive?: boolean;
  expiresAt?: string | null;
}

interface UpstashCredentials {
  url: string;
  token: string;
}

const REDIS_KEY = 'genqr:db';
const MAX_STORED_SCANS = 500;

function getUpstashCredentials(): UpstashCredentials | null {
  const url =
    process.env.UPSTASH_REDIS_REST_URL?.trim() ||
    process.env.KV_REST_API_URL?.trim();
  const token =
    process.env.UPSTASH_REDIS_REST_TOKEN?.trim() ||
    process.env.KV_REST_API_TOKEN?.trim();

  if (url && token) {
    return { url: url.replace(/\/+$/, ''), token };
  }
  return null;
}

export function getStorageMode(): StorageMode {
  return getUpstashCredentials() ? 'upstash-redis' : 'local-file';
}

function isReadOnlyFsError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const code = (error as NodeJS.ErrnoException).code;
  return code === 'EROFS' || code === 'EACCES' || code === 'EPERM';
}

async function fileExists(filePath: string): Promise<boolean> {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}

function normalizeEntry(raw: Partial<URLEntry> & { slug: string; originalUrl: string }): URLEntry {
  const clicks = typeof raw.clicks === 'number' && Number.isFinite(raw.clicks) ? raw.clicks : 0;
  const uniqueClicks =
    typeof raw.uniqueClicks === 'number' && Number.isFinite(raw.uniqueClicks)
      ? raw.uniqueClicks
      : clicks;

  const entry: URLEntry = {
    originalUrl: raw.originalUrl,
    slug: raw.slug,
    createdAt: typeof raw.createdAt === 'string' && raw.createdAt ? raw.createdAt : new Date().toISOString(),
    clicks,
    uniqueClicks,
    isActive: raw.isActive ?? true,
  };

  if (typeof raw.passwordHash === 'string' && raw.passwordHash) {
    entry.passwordHash = raw.passwordHash;
  }
  if (typeof raw.label === 'string' && raw.label.trim()) {
    entry.label = raw.label.trim();
  }
  if (Array.isArray(raw.tags) && raw.tags.length > 0) {
    const cleanedTags = raw.tags.filter((t): t is string => typeof t === 'string' && t.trim().length > 0);
    if (cleanedTags.length > 0) {
      entry.tags = cleanedTags;
    }
  }
  if (raw.source) {
    entry.source = raw.source;
  }
  if (typeof raw.expiresAt === 'string' && raw.expiresAt) {
    entry.expiresAt = raw.expiresAt;
  }
  if (typeof raw.firstScannedAt === 'string' && raw.firstScannedAt) {
    entry.firstScannedAt = raw.firstScannedAt;
  }
  if (typeof raw.lastScannedAt === 'string' && raw.lastScannedAt) {
    entry.lastScannedAt = raw.lastScannedAt;
  }
  if (Array.isArray(raw.scans)) {
    entry.scans = raw.scans;
  }

  return entry;
}

function normalizeDbMap(raw: unknown): Record<string, URLEntry> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {};
  }

  const normalized: Record<string, URLEntry> = {};
  for (const [slug, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!value || typeof value !== 'object') continue;
    const candidate = value as Partial<URLEntry>;
    if (typeof candidate.originalUrl !== 'string') continue;
    normalized[slug] = normalizeEntry({
      ...candidate,
      slug: typeof candidate.slug === 'string' && candidate.slug ? candidate.slug : slug,
      originalUrl: candidate.originalUrl,
    });
  }
  return normalized;
}

async function readUpstashDb(creds: UpstashCredentials): Promise<Record<string, URLEntry>> {
  const res = await fetch(creds.url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${creds.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(['GET', REDIS_KEY]),
    cache: 'no-store',
  });

  if (!res.ok) {
    throw new Error(`Upstash Redis GET failed with status ${res.status}`);
  }

  const payload = (await res.json()) as { result?: unknown; error?: string };
  if (payload.error) {
    throw new Error(`Upstash Redis GET error: ${payload.error}`);
  }

  if (typeof payload.result !== 'string' || !payload.result.trim()) {
    return {};
  }

  return normalizeDbMap(JSON.parse(payload.result));
}

async function writeUpstashDb(creds: UpstashCredentials, data: Record<string, URLEntry>): Promise<void> {
  const res = await fetch(creds.url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${creds.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(['SET', REDIS_KEY, JSON.stringify(data)]),
    cache: 'no-store',
  });

  if (!res.ok) {
    throw new Error(`Upstash Redis SET failed with status ${res.status}`);
  }

  const payload = (await res.json()) as { error?: string };
  if (payload.error) {
    throw new Error(`Upstash Redis SET error: ${payload.error}`);
  }
}

async function seedFallbackIfNeeded(): Promise<void> {
  if (await fileExists(fallbackDbPath)) return;

  if (await fileExists(primaryDbPath)) {
    try {
      const seedData = await fs.readFile(primaryDbPath, 'utf8');
      await fs.writeFile(fallbackDbPath, seedData, 'utf8');
      return;
    } catch {
      // Fall through to empty initialization if primary cannot be read
    }
  }

  await fs.writeFile(fallbackDbPath, JSON.stringify({}), 'utf8');
}

async function getActiveReadPath(): Promise<string> {
  if (useFallback || (await fileExists(fallbackDbPath))) {
    useFallback = true;
    return fallbackDbPath;
  }
  return primaryDbPath;
}

async function readLocalDb(): Promise<Record<string, URLEntry>> {
  const activePath = await getActiveReadPath();

  if (!(await fileExists(activePath))) {
    try {
      await fs.mkdir(path.dirname(activePath), { recursive: true });
      await fs.writeFile(activePath, JSON.stringify({}), 'utf8');
      return {};
    } catch (error) {
      if (isReadOnlyFsError(error) && activePath !== fallbackDbPath) {
        useFallback = true;
        try {
          await seedFallbackIfNeeded();
          const data = await fs.readFile(fallbackDbPath, 'utf8');
          return normalizeDbMap(JSON.parse(data));
        } catch (fallbackErr) {
          console.error('Failed to initialize fallback DB:', fallbackErr);
          return {};
        }
      }
      console.error('Failed to initialize DB:', error);
      return {};
    }
  }

  try {
    const raw = await fs.readFile(activePath, 'utf8');
    return normalizeDbMap(JSON.parse(raw));
  } catch (error) {
    console.error('Error reading DB:', error);
    return {};
  }
}

async function writeLocalDb(data: Record<string, URLEntry>): Promise<void> {
  const targetPath = useFallback ? fallbackDbPath : primaryDbPath;
  const serialized = JSON.stringify(data, null, 2);

  try {
    await fs.mkdir(path.dirname(targetPath), { recursive: true });
    await fs.writeFile(targetPath, serialized, 'utf8');
  } catch (error) {
    if (isReadOnlyFsError(error) && targetPath !== fallbackDbPath) {
      useFallback = true;
      try {
        await seedFallbackIfNeeded();
        await fs.writeFile(fallbackDbPath, serialized, 'utf8');
        return;
      } catch (fallbackErr) {
        console.error('Error writing fallback DB:', fallbackErr);
        return;
      }
    }
    console.error('Error writing DB:', error);
  }
}

async function readDb(): Promise<Record<string, URLEntry>> {
  const creds = getUpstashCredentials();
  if (creds) {
    return readUpstashDb(creds);
  }
  return readLocalDb();
}

async function writeDb(data: Record<string, URLEntry>): Promise<void> {
  const creds = getUpstashCredentials();
  if (creds) {
    await writeUpstashDb(creds, data);
    return;
  }
  await writeLocalDb(data);
}

function enqueueMutation<T>(task: () => Promise<T>): Promise<T> {
  const result = writeQueue.then(task, task);
  writeQueue = result.then(
    () => undefined,
    () => undefined
  );
  return result;
}

export async function getAllUrls(): Promise<URLEntry[]> {
  const db = await readDb();
  return Object.values(db).sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
}

export async function getUrlBySlug(slug: string): Promise<URLEntry | null> {
  const db = await readDb();
  return db[slug] ?? null;
}

export async function addUrl(entry: URLEntry): Promise<boolean> {
  return enqueueMutation(async () => {
    const db = await readDb();
    if (db[entry.slug]) {
      return false;
    }
    db[entry.slug] = normalizeEntry(entry);
    await writeDb(db);
    return true;
  });
}

export async function updateUrl(slug: string, patch: UpdateUrlPatch): Promise<URLEntry | null> {
  return enqueueMutation(async () => {
    const db = await readDb();
    const existing = db[slug];
    if (!existing) {
      return null;
    }

    const updated: URLEntry = { ...existing };

    if (typeof patch.originalUrl === 'string') {
      updated.originalUrl = patch.originalUrl.trim();
    }

    if (patch.label === null || patch.label === '') {
      delete updated.label;
    } else if (typeof patch.label === 'string') {
      const trimmed = patch.label.trim();
      if (trimmed) {
        updated.label = trimmed;
      } else {
        delete updated.label;
      }
    }

    if (patch.tags === null) {
      delete updated.tags;
    } else if (Array.isArray(patch.tags)) {
      const cleaned = Array.from(
        new Set(patch.tags.map((t) => t.trim()).filter((t) => t.length > 0))
      );
      if (cleaned.length > 0) {
        updated.tags = cleaned;
      } else {
        delete updated.tags;
      }
    }

    if (typeof patch.isActive === 'boolean') {
      updated.isActive = patch.isActive;
    }

    if (patch.expiresAt === null || patch.expiresAt === '') {
      delete updated.expiresAt;
    } else if (typeof patch.expiresAt === 'string') {
      updated.expiresAt = patch.expiresAt;
    }

    const normalized = normalizeEntry(updated);
    db[slug] = normalized;
    await writeDb(db);
    return normalized;
  });
}

export async function deleteUrl(slug: string): Promise<boolean> {
  return enqueueMutation(async () => {
    const db = await readDb();
    if (!db[slug]) {
      return false;
    }
    delete db[slug];
    await writeDb(db);
    return true;
  });
}

export async function recordScan(slug: string, meta: ScanMeta): Promise<URLEntry | null> {
  return enqueueMutation(async () => {
    const db = await readDb();
    const existing = db[slug];
    if (!existing) {
      return null;
    }

    const entry = normalizeEntry(existing);
    const existingScans = entry.scans ?? [];
    const isUnique = !existingScans.some((scan) => scan.visitorHash === meta.visitorHash);
    const now = new Date().toISOString();

    const scanEvent: ScanEvent = {
      id: crypto.randomUUID().slice(0, 12),
      timestamp: now,
      device: meta.device,
      os: meta.os,
      browser: meta.browser,
      country: meta.country,
      ...(meta.city ? { city: meta.city } : {}),
      ...(meta.region ? { region: meta.region } : {}),
      referer: meta.referer,
      visitorHash: meta.visitorHash,
      isUnique,
    };

    entry.clicks = (entry.clicks || 0) + 1;
    if (isUnique) {
      entry.uniqueClicks = (entry.uniqueClicks || 0) + 1;
    }
    if (!entry.firstScannedAt) {
      entry.firstScannedAt = now;
    }
    entry.lastScannedAt = now;
    entry.scans = [scanEvent, ...existingScans].slice(0, MAX_STORED_SCANS);

    db[slug] = entry;
    await writeDb(db);
    return entry;
  });
}
