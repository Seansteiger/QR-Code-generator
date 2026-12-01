'use client';

import { useState } from 'react';
import { Lock, ArrowRight } from 'lucide-react';
import { CardSpotlight, ShimmerButton, ToastBanner } from '@/components/ui/InsporaPrimitives';
import { isSafeHttpUrl } from '@/lib/url';

export default function PasswordPrompt({ slug }: { slug: string }) {
    const [password, setPassword] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [isLoading, setIsLoading] = useState(false);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsLoading(true);
        setError(null);

        try {
            const res = await fetch('/api/verify-password', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({ slug, password }),
            });

            const data = await res.json();

            if (!res.ok) {
                throw new Error(data.error || 'Could not verify password');
            }

            if (!isSafeHttpUrl(data.url)) {
                throw new Error('Blocked unsafe destination URL');
            }

            window.location.href = data.url;
        } catch (err: unknown) {
            const message = err instanceof Error ? err.message : 'Something went wrong';
            setError(message);
            setIsLoading(false);
        }
    };

    return (
        <main className="min-h-screen flex items-center justify-center p-4 bg-[var(--surface-canvas)] text-[var(--text-primary)]">
            <CardSpotlight className="w-full max-w-md p-7 sm:p-8 animate-[auth-shell-in_200ms_cubic-bezier(0.2,0.8,0.2,1)]">
                <div className="mb-6">
                    <div className="inline-flex items-center gap-2 text-[#18181b] dark:text-[#fafafa]">
                        <Lock className="size-4 text-[#71717a] dark:text-[#a1a1aa]" />
                        <h1 className="text-xl font-semibold">
                            Protected link
                        </h1>
                    </div>
                    <p className="mt-1.5 text-sm text-[#71717a] dark:text-[#a1a1aa]">
                        Enter the password to open this link.
                    </p>
                </div>

                <form onSubmit={handleSubmit} className="space-y-4">
                    <div>
                        <label
                            htmlFor="link-password"
                            className="block text-xs font-medium text-[#71717a] dark:text-[#a1a1aa] mb-1.5"
                        >
                            Password
                        </label>
                        <input
                            id="link-password"
                            type="password"
                            required
                            autoFocus
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="Enter password"
                            className="w-full rounded-xl border border-black/[0.08] dark:border-white/[0.1] bg-white dark:bg-[#09090b] px-3.5 py-2.5 text-sm text-[#18181b] dark:text-[#fafafa] placeholder:text-[#a1a1aa] dark:placeholder:text-[#71717a] focus:outline-none focus:ring-2 focus:ring-black/15 dark:focus:ring-white/20 transition-[box-shadow,border-color] duration-150"
                        />
                    </div>

                    <ToastBanner
                        message={error}
                        tone="error"
                        onDismiss={() => setError(null)}
                    />

                    <ShimmerButton
                        type="submit"
                        disabled={isLoading || !password}
                        className="w-full py-2.5"
                    >
                        <span>{isLoading ? 'Checking...' : 'Open link'}</span>
                        {!isLoading && <ArrowRight className="size-4 translate-x-[1px]" />}
                    </ShimmerButton>
                </form>
            </CardSpotlight>
        </main>
    );
}
