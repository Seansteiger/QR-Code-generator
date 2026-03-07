import { NextResponse } from 'next/server';
import { addUrl, URLEntry } from '@/lib/db';
import { nanoid } from 'nanoid';
import bcrypt from 'bcryptjs';

// Validate basic URL
const isValidUrl = (urlString: string) => {
    try {
        new URL(urlString);
        return true;
    } catch (e) {
        return false;
    }
};

export async function POST(req: Request) {
    try {
        const body = await req.json();
        const { url, customSlug, password } = body;

        if (!url || !isValidUrl(url)) {
            return NextResponse.json({ error: 'Invalid URL provided' }, { status: 400 });
        }

        let slug = customSlug;

        // Auto-generate if not provided
        if (!slug) {
            slug = nanoid(6); // 6 char random hash
        } else {
            // Validate custom slug
            if (!/^[a-zA-Z0-9_-]+$/.test(slug)) {
                return NextResponse.json({ error: 'Custom slug contains invalid characters' }, { status: 400 });
            }
        }

        let passwordHash = undefined;
        if (password && password.trim().length > 0) {
            const salt = await bcrypt.genSalt(10);
            passwordHash = await bcrypt.hash(password, salt);
        }

        const entry: URLEntry = {
            originalUrl: url,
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
