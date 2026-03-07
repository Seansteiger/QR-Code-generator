import { redirect, notFound } from 'next/navigation';
import { getUrlBySlug, incrementClick } from '@/lib/db';
import PasswordPrompt from '@/components/PasswordPrompt';

export default async function SlugPage({ params }: { params: Promise<{ slug: string }> }) {
    const { slug } = await params;

    if (!slug) {
        notFound();
    }

    const urlEntry = getUrlBySlug(slug);

    if (!urlEntry) {
        notFound();
    }

    // If password protected, show the prompt UI client
    if (urlEntry.passwordHash) {
        return <PasswordPrompt slug={slug} />;
    }

    // Increment clicks in DB synchronously before redirect
    incrementClick(slug);

    // Redirect to original URL since public
    redirect(urlEntry.originalUrl);
}
