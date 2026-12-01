import { NextResponse } from 'next/server';
import {
  createTrackedLink,
  getRequestOrigin,
  isApiAuthorized,
} from '@/lib/analytics';

export async function POST(req: Request) {
  if (!isApiAuthorized(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await req.json();
    const { url, customSlug, password, label, tags, source, expiresAt } = body ?? {};

    const result = await createTrackedLink({
      url,
      customSlug,
      password,
      label,
      tags,
      source,
      expiresAt,
      defaultSource: 'web',
      origin: getRequestOrigin(req),
    });

    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    return NextResponse.json(
      {
        success: true,
        shortUrl: result.summary.shortUrl,
        entry: result.summary,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('API Error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
