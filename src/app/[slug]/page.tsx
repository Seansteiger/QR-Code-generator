import Link from 'next/link';
import { headers } from 'next/headers';
import { redirect, notFound } from 'next/navigation';
import { ArrowLeft, Clock, PauseCircle } from 'lucide-react';
import { getUrlBySlug, recordScan } from '@/lib/db';
import { isSafeHttpUrl } from '@/lib/url';
import { buildScanMeta } from '@/lib/analytics';
import PasswordPrompt from '@/components/PasswordPrompt';
import { CardSpotlight } from '@/components/ui/InsporaPrimitives';

export const dynamic = 'force-dynamic';

function LinkUnavailablePage({
  title,
  description,
  kind,
}: {
  title: string;
  description: string;
  kind: 'paused' | 'expired';
}) {
  const Icon = kind === 'paused' ? PauseCircle : Clock;

  return (
    <main className="min-h-screen flex items-center justify-center p-4 bg-[var(--surface-canvas)] text-[var(--text-primary)]">
      <CardSpotlight className="w-full max-w-md p-7 sm:p-8 animate-[auth-shell-in_200ms_cubic-bezier(0.2,0.8,0.2,1)]">
        <div className="mb-6">
          <div className="inline-flex items-center gap-2 text-[#18181b] dark:text-[#fafafa]">
            <Icon className="size-4 text-[#71717a] dark:text-[#a1a1aa]" />
            <h1 className="text-xl font-semibold">{title}</h1>
          </div>
          <p className="mt-2 text-sm leading-relaxed text-[#71717a] dark:text-[#a1a1aa]">
            {description}
          </p>
        </div>

        <Link
          href="/"
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-black/[0.08] dark:border-white/[0.1] bg-[#fafafa] dark:bg-[#111114] px-4 py-2.5 text-sm font-medium text-[#18181b] dark:text-[#fafafa] hover:bg-[#f4f4f5] dark:hover:bg-[#18181b] transition-[background-color,transform] duration-150 active:scale-[0.98]"
        >
          <ArrowLeft className="size-4" />
          <span>Back to GenQR</span>
        </Link>
      </CardSpotlight>
    </main>
  );
}

export default async function SlugPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;

  if (!slug) {
    notFound();
  }

  const urlEntry = await getUrlBySlug(slug);

  if (!urlEntry || !isSafeHttpUrl(urlEntry.originalUrl)) {
    notFound();
  }

  if (!urlEntry.isActive) {
    return (
      <LinkUnavailablePage
        kind="paused"
        title="This link is paused"
        description="The owner has temporarily paused this short link. Please check back later."
      />
    );
  }

  if (urlEntry.expiresAt && new Date(urlEntry.expiresAt) < new Date()) {
    return (
      <LinkUnavailablePage
        kind="expired"
        title="This link has expired"
        description="This short link is no longer active because its expiration time has passed."
      />
    );
  }

  if (urlEntry.passwordHash) {
    return <PasswordPrompt slug={slug} />;
  }

  try {
    const reqHeaders = await headers();
    const meta = buildScanMeta(reqHeaders);
    await recordScan(slug, meta);
  } catch (error) {
    console.error('Failed to record scan:', error);
  }

  redirect(urlEntry.originalUrl);
}
