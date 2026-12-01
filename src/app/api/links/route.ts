import { NextResponse } from 'next/server';
import { getAllUrls, getStorageMode } from '@/lib/db';
import { buildLinkSummary, getRequestOrigin, isApiAuthorized } from '@/lib/analytics';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  if (!isApiAuthorized(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const { searchParams } = new URL(req.url);
    const q = searchParams.get('q')?.trim().toLowerCase() ?? '';
    const tag = searchParams.get('tag')?.trim().toLowerCase() ?? '';
    const usedParam = searchParams.get('used')?.trim().toLowerCase();
    const statusParam = searchParams.get('status')?.trim().toLowerCase();

    const allUrls = await getAllUrls();
    const origin = getRequestOrigin(req);

    const summary = {
      totalLinks: allUrls.length,
      usedLinks: allUrls.filter((entry) => (entry.clicks || 0) > 0).length,
      unusedLinks: allUrls.filter((entry) => (entry.clicks || 0) === 0).length,
      totalScans: allUrls.reduce((acc, entry) => acc + (entry.clicks || 0), 0),
      uniqueScans: allUrls.reduce(
        (acc, entry) => acc + (entry.uniqueClicks ?? entry.clicks ?? 0),
        0
      ),
    };

    const filtered = allUrls.filter((entry) => {
      if (q) {
        const matchesSlug = entry.slug.toLowerCase().includes(q);
        const matchesUrl = entry.originalUrl.toLowerCase().includes(q);
        const matchesLabel = entry.label?.toLowerCase().includes(q) ?? false;
        const matchesTag = entry.tags?.some((t) => t.toLowerCase().includes(q)) ?? false;
        if (!matchesSlug && !matchesUrl && !matchesLabel && !matchesTag) {
          return false;
        }
      }

      if (tag) {
        const hasTag = entry.tags?.some((t) => t.toLowerCase() === tag) ?? false;
        if (!hasTag) {
          return false;
        }
      }

      if (usedParam === 'true' && (entry.clicks || 0) <= 0) {
        return false;
      }
      if (usedParam === 'false' && (entry.clicks || 0) > 0) {
        return false;
      }

      if (statusParam === 'active' && !entry.isActive) {
        return false;
      }
      if (statusParam === 'paused' && entry.isActive) {
        return false;
      }

      return true;
    });

    const links = filtered.map((entry) => buildLinkSummary(entry, origin));

    return NextResponse.json({
      ok: true,
      storageMode: getStorageMode(),
      summary,
      links,
    });
  } catch (error) {
    console.error('List links error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
