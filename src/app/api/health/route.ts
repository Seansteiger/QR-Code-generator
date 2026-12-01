import { NextResponse } from 'next/server';
import { getAllUrls, getStorageMode } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const urls = await getAllUrls();
    return NextResponse.json({
      ok: true,
      service: 'genqr',
      storageMode: getStorageMode(),
      totalLinks: urls.length,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error('Health check failed:', error);
    return NextResponse.json(
      {
        ok: false,
        service: 'genqr',
        storageMode: getStorageMode(),
        error: 'Storage backend unavailable',
        timestamp: new Date().toISOString(),
      },
      { status: 503 }
    );
  }
}
