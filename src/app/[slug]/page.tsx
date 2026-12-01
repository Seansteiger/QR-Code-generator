import { redirect, notFound } from 'next/navigation';
import { getUrlBySlug, incrementClick } from '@/lib/db';
import { isSafeHttpUrl } from '@/lib/url';
import PasswordPrompt from '@/components/PasswordPrompt';

export default async function SlugPage({ params }: { params: Promise<{ slug: string }> }) {
    const { slug } = await params;

    if (!slug) {
        notFound();
    }

    const urlEntry = getUrlBySlug(slug);

    if (!urlEntry || !isSafeHttpUrl(urlEntry.originalUrl)) {
        notFound();
    }

    if (urlEntry.passwordHash) {
        return <PasswordPrompt slug={slug} />;
    }

    try {
        incrementClick(slug);
    } catch (error) {
        console.error('Failed to increment click count:', error);
    }

    redirect(urlEntry.originalUrl);
}
