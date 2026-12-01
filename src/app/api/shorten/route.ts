import { NextResponse } from 'next/server';
import { addUrl, URLEntry } from '@/lib/db';
import { isSafeHttpUrl } from '@/lib/url';
import { nanoid } from 'nanoid';
import bcrypt from 'bcryptjs';

export async function POST(req: Request) {
    try {
        const body = await req.json();
        const { url, customSlug, password } = body;

        if (!isSafeHttpUrl(url)) {
            return NextResponse.json(
                { error: 'Invalid URL provided. Only http and https links are supported.' },
                { status: 400 }
            );
        }

        const normalizedUrl = url.trim();
        let slug = typeof customSlug === 'string' ? customSlug.trim() : '';

        // Auto-generate if not provided
        if (!slug) {
            slug = nanoid(6);
        } else if (!/^[a-zA-Z0-9_-]+$/.test(slug)) {
            return NextResponse.json(
                { error: 'Custom alias can only contain letters, numbers, hyphens, and underscores.' },
                { status: 400 }
            );
        }

        let passwordHash: string | undefined;
        if (typeof password === 'string' && password.trim().length > 0) {
            const salt = await bcrypt.genSalt(10);
            passwordHash = await bcrypt.hash(password, salt);
        }

        const entry: URLEntry = {
            originalUrl: normalizedUrl,
            slug,
            createdAt: new Date().toISOString(),
            clicks: 0,
            ...(passwordHash && { passwordHash }),
        };

        const success = addUrl(entry);
        if (!success) {
            return NextResponse.json({ error: 'That custom alias is already taken.' }, { status: 409 });
        }

        return NextResponse.json({ success: true, entry }, { status: 201 });
    } catch (error) {
        console.error('API Error:', error);
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
}
