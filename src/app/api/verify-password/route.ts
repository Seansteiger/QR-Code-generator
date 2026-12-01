import { NextResponse } from 'next/server';
import { getUrlBySlug, incrementClick } from '@/lib/db';
import { isSafeHttpUrl } from '@/lib/url';
import bcrypt from 'bcryptjs';

export async function POST(req: Request) {
    try {
        const { slug, password } = await req.json();

        if (typeof slug !== 'string' || !slug || typeof password !== 'string' || !password) {
            return NextResponse.json({ error: 'Missing link alias or password' }, { status: 400 });
        }

        const urlEntry = getUrlBySlug(slug);

        if (!urlEntry) {
            return NextResponse.json({ error: 'Link not found' }, { status: 404 });
        }

        if (!urlEntry.passwordHash) {
            return NextResponse.json({ error: 'Link is not password protected' }, { status: 400 });
        }

        if (!isSafeHttpUrl(urlEntry.originalUrl)) {
            return NextResponse.json({ error: 'Destination URL has an invalid protocol' }, { status: 400 });
        }

        const isMatch = await bcrypt.compare(password, urlEntry.passwordHash);

        if (!isMatch) {
            return NextResponse.json({ error: 'Incorrect password' }, { status: 401 });
        }

        try {
            incrementClick(slug);
        } catch (err) {
            console.error('Failed to increment click count:', err);
        }

        return NextResponse.json({ success: true, url: urlEntry.originalUrl });
    } catch (error) {
        console.error('Verify error:', error);
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
}
