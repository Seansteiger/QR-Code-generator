import fs from 'fs';
import path from 'path';

const dbPath = path.join(process.cwd(), 'src/data/urls.json');

// Interface for URL Entry
export interface URLEntry {
  originalUrl: string;
  slug: string;
  createdAt: string;
  clicks: number;
  passwordHash?: string;
}

// Read the database
export function getDb(): Record<string, URLEntry> {
  if (!fs.existsSync(dbPath)) {
    // If it doesn't exist, create it.
    try {
      const dirPath = path.dirname(dbPath);
      if (!fs.existsSync(dirPath)) {
        fs.mkdirSync(dirPath, { recursive: true });
      }
      fs.writeFileSync(dbPath, JSON.stringify({}), 'utf8');
      return {};
    } catch (e) {
      console.error("Failed to initialize db", e);
      return {};
    }
  }

  try {
    const data = fs.readFileSync(dbPath, 'utf8');
    return JSON.parse(data) || {};
  } catch (error) {
    console.error('Error reading DB:', error);
    return {};
  }
}

// Write to the database
export function saveDb(data: Record<string, URLEntry>) {
  try {
    fs.writeFileSync(dbPath, JSON.stringify(data, null, 2), 'utf8');
  } catch (error) {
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
  // Don't overwrite existing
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
