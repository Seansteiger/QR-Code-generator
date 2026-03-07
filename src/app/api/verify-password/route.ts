import { NextResponse } from 'next/server';
import { getUrlBySlug, incrementClick } from '@/lib/db';
import bcrypt from 'bcryptjs';

export async function POST(req: Request) {
    try {
        const { slug, password } = await req.json();

        if (!slug || !password) {
            return NextResponse.json({ error: 'Missing slug or password' }, { status: 400 });
        }

        const urlEntry = getUrlBySlug(slug);

        if (!urlEntry) {
            return NextResponse.json({ error: 'Link not found' }, { status: 404 });
        }

        if (!urlEntry.passwordHash) {
            return NextResponse.json({ error: 'Link is not password protected' }, { status: 400 });
        }

        const isMatch = await bcrypt.compare(password, urlEntry.passwordHash);

        if (!isMatch) {
            return NextResponse.json({ error: 'Invalid password' }, { status: 401 });
        }

        // Since it's verified, we increment clicks here just before they load the URL from front-end
        incrementClick(slug);

        return NextResponse.json({ success: true, url: urlEntry.originalUrl });

    } catch (error) {
        console.error('Verify error:', error);
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
}
