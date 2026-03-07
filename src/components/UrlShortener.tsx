'use client';

import { useState } from 'react';
import { Copy, Check, Link as LinkIcon, AlertCircle } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';

export default function UrlShortener() {
    const [url, setUrl] = useState('');
    const [customSlug, setCustomSlug] = useState('');
    const [password, setPassword] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState('');
    const [result, setResult] = useState<{ shortUrl: string; originalUrl: string } | null>(null);
    const [copied, setCopied] = useState(false);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsLoading(true);
        setError('');
        setResult(null);

        try {
            const res = await fetch('/api/shorten', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    url,
                    customSlug: customSlug || undefined,
                    password: password || undefined
                }),
            });

            const data = await res.json();

            if (!res.ok) {
                throw new Error(data.error || 'Something went wrong');
            }

            // We expect the original domain to be the current window origin
            const shortUrl = `${window.location.origin}/${data.entry.slug}`;
            setResult({ shortUrl, originalUrl: data.entry.originalUrl });
            setUrl('');
            setCustomSlug('');
            setPassword('');
        } catch (err: any) {
            setError(err.message);
        } finally {
            setIsLoading(false);
        }
    };

    const copyToClipboard = () => {
        if (result) {
            navigator.clipboard.writeText(result.shortUrl);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
        }
    };

    return (
        <div className="space-y-6">
            <div className="text-center mb-6">
                <h2 className="text-2xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-blue-400 to-indigo-400">Shorten Your Links</h2>
                <p className="text-slate-400 mt-2 text-sm">Create compact, secure links instantly.</p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                    <label className="block text-sm font-medium text-slate-300 mb-1">Destination URL</label>
                    <div className="relative">
                        <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                            <LinkIcon className="h-5 w-5 text-slate-400" />
                        </div>
                        <input
                            type="url"
                            required
                            placeholder="https://example.com/very/long/url"
                            className="glass-input pl-10"
                            value={url}
                            onChange={(e) => setUrl(e.target.value)}
                        />
                    </div>
                </div>

                <div>
                    <div>
                        <label className="block text-sm font-medium text-slate-300 mb-1">Custom Back-half (Optional)</label>
                        <div className="flex items-center">
                            <span className="glass px-4 py-3 rounded-l-xl text-slate-400 border-r-0 rounded-r-none">
                                doma.in/
                            </span>
                            <input
                                type="text"
                                placeholder="my-custom-link"
                                className="glass-input rounded-l-none border-l-0 focus:ring-0 focus:border-brand-500"
                                value={customSlug}
                                onChange={(e) => setCustomSlug(e.target.value)}
                            />
                        </div>
                    </div>

                    <div>
                        <label className="block text-sm font-medium text-slate-300 mb-1">Password Protection (Optional)</label>
                        <div className="relative">
                            <input
                                type="password"
                                placeholder="Lock this link with a password"
                                className="glass-input"
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                            />
                        </div>
                    </div>
                </div>

                {error && (
                    <div className="p-3 bg-red-500/10 border border-red-500/50 rounded-lg flex items-center gap-2 text-red-400 text-sm">
                        <AlertCircle className="w-4 h-4" />
                        <span>{error}</span>
                    </div>
                )}

                <button
                    type="submit"
                    disabled={isLoading || !url}
                    className="glass-button-primary w-full flex justify-center py-3.5 mt-2"
                >
                    {isLoading ? 'Shortening...' : 'Generate Short URL'}
                </button>
            </form>

            {result && (
                <div className="mt-8 p-6 glass-card border-green-500/30 bg-green-900/10 animate-in fade-in slide-in-from-bottom-4 duration-500">
                    <div className="flex flex-col md:flex-row items-center gap-6 justify-between">
                        <div className="flex-1 min-w-0 w-full">
                            <p className="text-sm text-green-400 mb-1 font-medium">✨ Success! Your short link is ready.</p>
                            <a href={result.shortUrl} target="_blank" rel="noopener noreferrer" className="text-xl font-bold text-white hover:text-blue-300 truncate block">
                                {result.shortUrl}
                            </a>
                            <p className="text-xs text-slate-400 mt-2 truncate">Points to: {result.originalUrl}</p>

                            <button
                                onClick={copyToClipboard}
                                className="mt-4 flex items-center gap-2 glass-button text-sm py-2 px-4"
                            >
                                {copied ? <Check className="w-4 h-4 text-green-400" /> : <Copy className="w-4 h-4" />}
                                {copied ? 'Copied to Clipboard' : 'Copy'}
                            </button>
                        </div>

                        <div className="p-3 bg-white rounded-xl shadow-lg shrink-0">
                            <QRCodeSVG value={result.shortUrl} size={90} level="M" />
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
