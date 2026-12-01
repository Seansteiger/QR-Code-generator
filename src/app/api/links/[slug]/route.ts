import { NextResponse } from 'next/server';
import { deleteUrl, getUrlBySlug, updateUrl, UpdateUrlPatch } from '@/lib/db';
import { isSafeHttpUrl } from '@/lib/url';
import {
  buildLinkAnalytics,
  buildLinkSummary,
  getRequestOrigin,
  isApiAuthorized,
  normalizeTags,
} from '@/lib/analytics';

export const dynamic = 'force-dynamic';

export async function GET(
  req: Request,
  context: { params: Promise<{ slug: string }> }
) {
  if (!isApiAuthorized(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const { slug } = await context.params;
    const entry = await getUrlBySlug(slug);

    if (!entry) {
      return NextResponse.json({ ok: false, error: 'Link not found' }, { status: 404 });
    }

    const origin = getRequestOrigin(req);
    return NextResponse.json({
      ok: true,
      link: buildLinkSummary(entry, origin),
      analytics: buildLinkAnalytics(entry),
    });
  } catch (error) {
    console.error('Get link error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ slug: string }> }
) {
  if (!isApiAuthorized(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const { slug } = await context.params;
    const body = await req.json();
    const { originalUrl, label, tags, isActive, expiresAt } = body ?? {};

    const patch: UpdateUrlPatch = {};

    if (originalUrl !== undefined) {
      if (!isSafeHttpUrl(originalUrl)) {
        return NextResponse.json(
          { error: 'Invalid URL provided. Only http and https links are supported.' },
          { status: 400 }
        );
      }
      patch.originalUrl = originalUrl.trim();
    }

    if (label !== undefined) {
      if (label === null) {
        patch.label = null;
      } else if (typeof label === 'string') {
        patch.label = label.trim().slice(0, 120);
      } else {
        return NextResponse.json({ error: 'Invalid label value.' }, { status: 400 });
      }
    }

    if (tags !== undefined) {
      if (tags === null) {
        patch.tags = null;
      } else {
        const normalized = normalizeTags(tags);
        patch.tags = normalized ?? [];
      }
    }

    if (isActive !== undefined) {
      if (typeof isActive !== 'boolean') {
        return NextResponse.json({ error: 'isActive must be a boolean.' }, { status: 400 });
      }
      patch.isActive = isActive;
    }

    if (expiresAt !== undefined) {
      if (expiresAt === null || expiresAt === '') {
        patch.expiresAt = null;
      } else if (typeof expiresAt === 'string') {
        const parsedDate = new Date(expiresAt.trim());
        if (Number.isNaN(parsedDate.getTime())) {
          return NextResponse.json(
            { error: 'Invalid expiresAt timestamp.' },
            { status: 400 }
          );
        }
        patch.expiresAt = parsedDate.toISOString();
      } else {
        return NextResponse.json({ error: 'Invalid expiresAt value.' }, { status: 400 });
      }
    }

    const updated = await updateUrl(slug, patch);
    if (!updated) {
      return NextResponse.json({ error: 'Link not found' }, { status: 404 });
    }

    const origin = getRequestOrigin(req);
    return NextResponse.json({
      ok: true,
      link: buildLinkSummary(updated, origin),
    });
  } catch (error) {
    console.error('Patch link error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ slug: string }> }
) {
  if (!isApiAuthorized(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const { slug } = await context.params;
    const deleted = await deleteUrl(slug);

    if (!deleted) {
      return NextResponse.json({ error: 'Link not found' }, { status: 404 });
    }

    return NextResponse.json({ ok: true, deleted: slug });
  } catch (error) {
    console.error('Delete link error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
