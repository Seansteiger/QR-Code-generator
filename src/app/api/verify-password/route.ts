import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { getUrlBySlug, recordScan } from '@/lib/db';
import { isSafeHttpUrl } from '@/lib/url';
import { buildScanMeta } from '@/lib/analytics';

export async function POST(req: Request) {
  try {
    const { slug, password } = await req.json();

    if (typeof slug !== 'string' || !slug || typeof password !== 'string' || !password) {
      return NextResponse.json({ error: 'Missing link alias or password' }, { status: 400 });
    }

    const urlEntry = await getUrlBySlug(slug);

    if (!urlEntry) {
      return NextResponse.json({ error: 'Link not found' }, { status: 404 });
    }

    if (!urlEntry.isActive) {
      return NextResponse.json({ error: 'This link is currently paused' }, { status: 403 });
    }

    if (urlEntry.expiresAt && new Date(urlEntry.expiresAt) < new Date()) {
      return NextResponse.json({ error: 'This link has expired' }, { status: 410 });
    }

    if (!urlEntry.passwordHash) {
      return NextResponse.json({ error: 'Link is not password protected' }, { status: 400 });
    }

    if (!isSafeHttpUrl(urlEntry.originalUrl)) {
      return NextResponse.json(
        { error: 'Destination URL has an invalid protocol' },
        { status: 400 }
      );
    }

    const isMatch = await bcrypt.compare(password, urlEntry.passwordHash);

    if (!isMatch) {
      return NextResponse.json({ error: 'Incorrect password' }, { status: 401 });
    }

    try {
      const meta = buildScanMeta(req.headers);
      await recordScan(slug, meta);
    } catch (err) {
      console.error('Failed to record scan telemetry:', err);
    }

    return NextResponse.json({ success: true, url: urlEntry.originalUrl });
  } catch (error) {
    console.error('Verify error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
