import fs from 'fs';
import os from 'os';
import path from 'path';

const primaryDbPath = path.join(process.cwd(), 'src/data/urls.json');
const fallbackDbPath = path.join(os.tmpdir(), 'genqr-urls.json');

let useFallback = false;

export interface URLEntry {
  originalUrl: string;
  slug: string;
  createdAt: string;
  clicks: number;
  passwordHash?: string;
}

function isReadOnlyFsError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const code = (error as NodeJS.ErrnoException).code;
  return code === 'EROFS' || code === 'EACCES' || code === 'EPERM';
}

function readJsonFile(filePath: string): Record<string, URLEntry> {
  const data = fs.readFileSync(filePath, 'utf8');
  return JSON.parse(data) || {};
}

function seedFallbackIfNeeded(): void {
  if (fs.existsSync(fallbackDbPath)) return;

  if (fs.existsSync(primaryDbPath)) {
    try {
      const seedData = fs.readFileSync(primaryDbPath, 'utf8');
      fs.writeFileSync(fallbackDbPath, seedData, 'utf8');
      return;
    } catch {
      // Fall through to empty initialization if primary cannot be read
    }
  }

  fs.writeFileSync(fallbackDbPath, JSON.stringify({}), 'utf8');
}

function getActiveReadPath(): string {
  if (useFallback || fs.existsSync(fallbackDbPath)) {
    useFallback = true;
    return fallbackDbPath;
  }
  return primaryDbPath;
}

// Read the database
export function getDb(): Record<string, URLEntry> {
  const activePath = getActiveReadPath();

  if (!fs.existsSync(activePath)) {
    try {
      const dirPath = path.dirname(activePath);
      if (!fs.existsSync(dirPath)) {
        fs.mkdirSync(dirPath, { recursive: true });
      }
      fs.writeFileSync(activePath, JSON.stringify({}), 'utf8');
      return {};
    } catch (error) {
      if (isReadOnlyFsError(error) && activePath !== fallbackDbPath) {
        useFallback = true;
        try {
          seedFallbackIfNeeded();
          return readJsonFile(fallbackDbPath);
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
    return readJsonFile(activePath);
  } catch (error) {
    console.error('Error reading DB:', error);
    return {};
  }
}

// Write to the database
export function saveDb(data: Record<string, URLEntry>) {
  const targetPath = useFallback ? fallbackDbPath : primaryDbPath;

  try {
    const dirPath = path.dirname(targetPath);
    if (!fs.existsSync(dirPath)) {
      fs.mkdirSync(dirPath, { recursive: true });
    }
    fs.writeFileSync(targetPath, JSON.stringify(data, null, 2), 'utf8');
  } catch (error) {
    if (isReadOnlyFsError(error) && targetPath !== fallbackDbPath) {
      useFallback = true;
      try {
        seedFallbackIfNeeded();
        fs.writeFileSync(fallbackDbPath, JSON.stringify(data, null, 2), 'utf8');
        return;
      } catch (fallbackErr) {
        console.error('Error writing fallback DB:', fallbackErr);
        return;
      }
    }
    console.error('Error writing DB:', error);
  }
}

// Helper to get by slug
export function getUrlBySlug(slug: string): URLEntry | null {
  const db = getDb();
  return db[slug] || null;
}

// Add a new URL entry
export function addUrl(entry: URLEntry): boolean {
  const db = getDb();
  if (db[entry.slug]) {
    return false;
  }
  db[entry.slug] = entry;
  saveDb(db);
  return true;
}

// Increment clicks
export function incrementClick(slug: string) {
  const db = getDb();
  if (db[slug]) {
    db[slug].clicks = (db[slug].clicks || 0) + 1;
    saveDb(db);
  }
}
