'use client';

import { useState, useRef, useEffect } from 'react';
import QRCodeStyling, { DotType, CornerSquareType, CornerDotType } from 'qr-code-styling';
import { Download, Upload, Trash2, Lock, Check, ChevronDown, ChevronUp } from 'lucide-react';
import { toPng, toJpeg } from 'html-to-image';

// ---- SVG ICONS FOR SELECTION ----
const PatternSquareIcon = () => (
    <svg viewBox="0 0 24 24" fill="currentColor" className="w-6 h-6"><path d="M4 4h4v4H4zm6 0h4v4h-4zm6 0h4v4h-4zM4 10h4v4H4zm6 0h4v4h-4zm6 0h4v4h-4zM4 16h4v4H4zm6 0h4v4h-4zm6 0h4v4h-4z" /></svg>
);
const PatternDotsIcon = () => (
    <svg viewBox="0 0 24 24" fill="currentColor" className="w-6 h-6"><circle cx="6" cy="6" r="2" /><circle cx="12" cy="6" r="2" /><circle cx="18" cy="6" r="2" /><circle cx="6" cy="12" r="2" /><circle cx="12" cy="12" r="2" /><circle cx="18" cy="12" r="2" /><circle cx="6" cy="18" r="2" /><circle cx="12" cy="18" r="2" /><circle cx="18" cy="18" r="2" /></svg>
);
const PatternRoundedIcon = () => (
    <svg viewBox="0 0 24 24" fill="currentColor" className="w-6 h-6"><rect x="4" y="4" width="4" height="4" rx="1" /><rect x="10" y="4" width="4" height="4" rx="1" /><rect x="16" y="4" width="4" height="4" rx="1" /><rect x="4" y="10" width="4" height="4" rx="1" /><rect x="10" y="10" width="4" height="4" rx="1" /><rect x="16" y="10" width="4" height="4" rx="1" /><rect x="4" y="16" width="4" height="4" rx="1" /><rect x="10" y="16" width="4" height="4" rx="1" /><rect x="16" y="16" width="4" height="4" rx="1" /></svg>
);
const CornerSquareIcon = () => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-8 h-8"><rect x="3" y="3" width="18" height="18" /></svg>
);
const CornerDotIcon = () => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-8 h-8"><circle cx="12" cy="12" r="9" /></svg>
);
const CornerRoundedIcon = () => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-8 h-8"><rect x="3" y="3" width="18" height="18" rx="5" /></svg>
);


// ---- FRAME STYLES ----
const FRAMES = [
    { id: 'none', label: 'None', icon: <div className="w-8 h-8 rounded border-2 border-slate-400 flex items-center justify-center"><div className="w-10 h-0.5 bg-slate-400 rotate-45 absolute"></div></div> },

    // Bottom Borders
    { id: 'bottom-solid', label: 'Solid Bottom', icon: <div className="w-8 h-8 border-2 border-slate-300 flex flex-col items-center justify-end"><div className="w-full h-2 bg-slate-300"></div></div> },
    { id: 'bottom-tooltip', label: 'Tooltip Bottom', icon: <div className="w-8 h-8 border-2 border-slate-300 flex flex-col items-center justify-end relative"><div className="w-full h-2 bg-slate-300"></div><div className="absolute -bottom-1 w-2 h-2 bg-slate-300 rotate-45"></div></div> },

    // Top Borders
    { id: 'top-solid', label: 'Solid Top', icon: <div className="w-8 h-8 border-2 border-slate-300 flex flex-col items-center justify-start"><div className="w-full h-2 bg-slate-300"></div></div> },
    { id: 'top-tooltip', label: 'Tooltip Top', icon: <div className="w-8 h-8 border-2 border-slate-300 flex flex-col items-center justify-start relative"><div className="w-full h-2 bg-slate-300"></div><div className="absolute -top-1 w-2 h-2 bg-slate-300 rotate-45"></div></div> },

    // Wrappers
    { id: 'polaroid', label: 'Polaroid', icon: <div className="w-8 h-10 border-2 border-slate-300 bg-white flex flex-col items-center p-1"><div className="w-full h-5 bg-slate-300 mb-1"></div></div> },
    { id: 'phone', label: 'Phone Mockup', icon: <div className="w-6 h-10 border-2 border-slate-300 rounded-lg flex flex-col items-center pt-1"><div className="w-2 h-[2px] bg-slate-300 rounded-full mb-1"></div><div className="w-4 h-4 bg-slate-300"></div></div> },
    { id: 'badge', label: 'Circle Badge', icon: <div className="w-8 h-8 border-2 border-slate-300 rounded-full flex flex-col items-center justify-center"><div className="w-4 h-4 bg-slate-300 mb-0.5"></div></div> },

    // Specialty
    { id: 'ticket', label: 'Ticket Event', icon: <div className="w-8 h-10 border border-slate-300 border-dashed rounded-md flex flex-col items-center p-1"><div className="w-full h-4 bg-slate-300 mb-1"></div></div> },
    { id: 'monitor', label: 'PC Monitor', icon: <div className="w-10 h-8 border-2 border-slate-300 rounded flex flex-col items-center justify-center relative"><div className="w-6 h-4 bg-slate-300"></div><div className="w-2 h-1 bg-slate-300 absolute -bottom-1"></div></div> },
    { id: 'clipboard', label: 'Clipboard', icon: <div className="w-8 h-10 border-2 border-slate-300 rounded flex flex-col items-center pt-1 relative"><div className="w-4 h-1 bg-slate-300 absolute -top-1 rounded"></div><div className="w-5 h-5 bg-slate-300 mt-1"></div></div> },
];

export default function QrGenerator() {
    const [data, setData] = useState('https://jozistudenthub.co.za/');

    // Customization State
    const [useGradient, setUseGradient] = useState(false);
    const [fgColor, setFgColor] = useState('#000000');
    const [fgColor2, setFgColor2] = useState('#3b82f6');
    const [bgColor, setBgColor] = useState('#ffffff');

    const [dotType, setDotType] = useState<DotType>('square');
    const [cornerSquareType, setCornerSquareType] = useState<CornerSquareType>('square');
    const [cornerDotType, setCornerDotType] = useState<CornerDotType>('square');
    const [logoBase64, setLogoBase64] = useState<string | null>(null);

    // Frame State
    const [frameType, setFrameType] = useState<string>('phone');
    const [frameText, setFrameText] = useState('SCAN ME');

    // Accordion State
    const [openSection, setOpenSection] = useState<string>('frame'); // 'frame', 'pattern', 'corners', 'logo'

    // Lock State
    const [password, setPassword] = useState('');
    const [lockedUrl, setLockedUrl] = useState<string | null>(null);
    const [isLocking, setIsLocking] = useState(false);
    const [lockError, setLockError] = useState('');

    // Refs
    const qrRef = useRef<HTMLDivElement>(null);
    const frameRef = useRef<HTMLDivElement>(null);
    const [qrCode] = useState<QRCodeStyling>(new QRCodeStyling({
        width: 200,
        height: 200,
        type: 'svg',
        imageOptions: { hideBackgroundDots: true, imageSize: 0.4, margin: 5 },
        dotsOptions: { color: fgColor, type: 'square' },
        backgroundOptions: { color: bgColor },
        cornersSquareOptions: { type: 'square', color: fgColor },
        cornersDotOptions: { type: 'square', color: fgColor }
    }));

    useEffect(() => {
        // Append directly once to stabilize the rendering tree 
        if (qrRef.current && !qrRef.current.hasChildNodes()) {
            qrCode.append(qrRef.current);
        }
    }, [qrCode]); // Only run on mount or qrCode instance change

    // Update QR Code
    useEffect(() => {
        const dotsOptions: any = { type: dotType };
        if (useGradient) {
            dotsOptions.gradient = {
                type: 'linear',
                rotation: 0,
                colorStops: [{ offset: 0, color: fgColor }, { offset: 1, color: fgColor2 }]
            };
        } else {
            dotsOptions.color = fgColor;
        }

        // No need to append here, append logic is in the first effect. We only update data here!
        qrCode.update({
            data: lockedUrl || data || "https://example.com",
            dotsOptions,
            backgroundOptions: { color: bgColor },
            cornersSquareOptions: { type: cornerSquareType, color: fgColor },
            cornersDotOptions: { type: cornerDotType, color: fgColor },
            image: logoBase64 || undefined
        });
    }, [data, fgColor, fgColor2, useGradient, bgColor, dotType, cornerSquareType, cornerDotType, logoBase64, lockedUrl, qrCode]);


    const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (file) {
            if (file.size > 2 * 1024 * 1024) return alert("Logo size should be under 2MB");
            const reader = new FileReader();
            reader.onload = (event) => setLogoBase64(event.target?.result as string);
            reader.readAsDataURL(file);
        }
    };

    const downloadImage = async (format: 'png' | 'jpeg') => {
        if (!frameRef.current) return;
        try {
            await toPng(frameRef.current, { cacheBust: true }); // warmup pass
            const dataUrl = format === 'png'
                ? await toPng(frameRef.current, { cacheBust: true, pixelRatio: 2 })
                : await toJpeg(frameRef.current, { cacheBust: true, pixelRatio: 2, quality: 0.95, backgroundColor: bgColor });

            const a = document.createElement('a');
            a.href = dataUrl;
            a.download = `qrcode-${Date.now()}.${format}`;
            a.click();
        } catch (e) {
            console.error('Error downloading image', e);
            alert('Failed to construct image.');
        }
    };

    const handleLockData = async () => {
        if (!data) return;
        if (!data.startsWith('http')) return setLockError('Only actual URLs can be locked (must start with http)');
        setIsLocking(true);
        setLockError('');

        try {
            const res = await fetch('/api/shorten', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ url: data, password })
            });
            const resData = await res.json();
            if (!res.ok) throw new Error(resData.error);

            setLockedUrl(`${window.location.origin}/${resData.entry.slug}`);
        } catch (err: any) {
            setLockError(err.message);
        } finally {
            setIsLocking(false);
        }
    };

    const toggleSection = (section: string) => {
        setOpenSection(openSection === section ? '' : section);
    };

    // Helper for rendering Frame preview container classes & structures  
    const getFrameWrapperStyle = (): React.CSSProperties => {
        let base: React.CSSProperties = {
            borderTopColor: fgColor, borderRightColor: fgColor, borderBottomColor: fgColor, borderLeftColor: fgColor,
            borderStyle: 'solid',
            borderTopWidth: 0, borderRightWidth: 0, borderBottomWidth: 0, borderLeftWidth: 0
        };

        if (frameType.startsWith('bottom-')) {
            base = { ...base, paddingBottom: '0.5rem', backgroundColor: bgColor, borderTopWidth: 4, borderRightWidth: 4, borderBottomWidth: 40, borderLeftWidth: 4, borderRadius: '1.5rem' };
        } else if (frameType.startsWith('top-')) {
            base = { ...base, paddingTop: '0.5rem', backgroundColor: bgColor, borderTopWidth: 40, borderRightWidth: 4, borderBottomWidth: 4, borderLeftWidth: 4, borderRadius: '1.5rem' };
        } else if (frameType === 'polaroid') {
            base = { ...base, backgroundColor: '#f8fafc', padding: '1.5rem', paddingBottom: '4rem', boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.4)' };
        } else if (frameType === 'phone') {
            base = { ...base, backgroundColor: '#0f172a', padding: '1rem', paddingTop: '3rem', paddingBottom: '4rem', borderTopWidth: 12, borderRightWidth: 12, borderBottomWidth: 12, borderLeftWidth: 12, borderRadius: '3rem' };
        } else if (frameType === 'badge') {
            base = { ...base, backgroundColor: bgColor, padding: '2rem', borderTopWidth: 8, borderRightWidth: 8, borderBottomWidth: 8, borderLeftWidth: 8, borderRadius: '9999px', aspectRatio: '1/1' };
        } else if (frameType === 'ticket') {
            base = { ...base, backgroundColor: bgColor, padding: '1.5rem', borderTopWidth: 2, borderRightWidth: 2, borderBottomWidth: 2, borderLeftWidth: 2, borderStyle: 'dashed', borderRadius: '0.5rem' };
        } else if (frameType === 'monitor') {
            base = { ...base, backgroundColor: '#e2e8f0', padding: '1rem', paddingTop: '1.5rem', paddingBottom: '2.5rem', borderTopWidth: 4, borderRightWidth: 4, borderBottomWidth: 4, borderLeftWidth: 4, borderRadius: '1rem', borderTopColor: '#94a3b8', borderRightColor: '#94a3b8', borderBottomColor: '#94a3b8', borderLeftColor: '#94a3b8' };
        } else if (frameType === 'clipboard') {
            base = { ...base, backgroundColor: '#e2e8f0', padding: '1.5rem', paddingTop: '3.5rem', borderTopWidth: 2, borderRightWidth: 2, borderBottomWidth: 2, borderLeftWidth: 2, borderRadius: '1rem' };
        } else {
            base = { ...base, backgroundColor: 'transparent' };
        }

        return base;
    };

    const getTooltipArrow = () => {
        if (frameType === 'bottom-tooltip') {
            return <div className="absolute -bottom-[20px] left-1/2 -translate-x-1/2 w-8 h-8 rotate-45 z-0" style={{ backgroundColor: bgColor, borderBottom: `4px solid ${fgColor}`, borderRight: `4px solid ${fgColor}` }}></div>;
        }
        if (frameType === 'top-tooltip') {
            return <div className="absolute -top-[20px] left-1/2 -translate-x-1/2 w-8 h-8 rotate-45 z-0" style={{ backgroundColor: bgColor, borderTop: `4px solid ${fgColor}`, borderLeft: `4px solid ${fgColor}` }}></div>;
        }
        return null;
    };


    const AccordionHeader = ({ title, id }: { title: string, id: string }) => (
        <button
            onClick={() => toggleSection(id)}
            className="w-full flex items-center justify-between p-4 bg-white/5 hover:bg-white/10 border border-white/10 rounded-xl transition-all font-semibold"
        >
            {title}
            {openSection === id ? <ChevronUp className="w-5 h-5 text-slate-400" /> : <ChevronDown className="w-5 h-5 text-slate-400" />}
        </button>
    );

    return (
        <div className="flex flex-col lg:flex-row gap-8 items-start relative">

            {/* Scrollable Left Settings Panel */}
            <div className="flex-1 w-full space-y-6 lg:pb-32">
                <div className="mb-4">
                    <h2 className="text-2xl font-bold">Design your QR code</h2>
                    <p className="text-slate-400 mt-2 text-sm">Create a beautiful, highly customized QR tag that stands out.</p>
                </div>

                <div className="space-y-2">
                    <label className="block text-sm font-medium text-slate-300">Target Data (URL or Text)</label>
                    <input
                        type="text"
                        className="glass-input"
                        value={data}
                        onChange={(e) => {
                            setData(e.target.value);
                            setLockedUrl(null);
                        }}
                        placeholder="https://example.com"
                    />
                </div>

                {/* Password Lock System */}
                <div className="p-4 bg-black/30 border border-white/5 rounded-2xl flex flex-col md:flex-row gap-4 items-center">
                    <div className="flex-1 w-full">
                        <label className="flex items-center gap-2 text-sm font-medium text-slate-300 mb-2">
                            <Lock className="w-4 h-4 text-blue-400" /> Optional Password Protection
                        </label>
                        <input
                            type="password"
                            placeholder="Lock access with a password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            className="glass-input py-2 text-sm"
                        />
                    </div>
                    <div className="shrink-0 w-full md:w-auto self-end">
                        <button
                            onClick={handleLockData}
                            disabled={isLocking || !password || lockedUrl !== null}
                            className="w-full glass-button py-2 px-6 bg-blue-600/20 text-blue-300 border-blue-500/30 disabled:opacity-50"
                        >
                            {lockedUrl ? <Check className="w-4 h-4 mx-auto" /> : isLocking ? '...' : 'Generate Secure Lock'}
                        </button>
                    </div>
                </div>
                {lockError && <p className="text-red-400 text-xs">{lockError}</p>}
                {lockedUrl && <p className="text-green-400 text-xs">Successfully locked: {lockedUrl}</p>}

                <div className="h-px w-full bg-white/10 my-8"></div>

                {/* --- ACCORDIONS --- */}

                {/* 1. FRAME */}
                <div className="space-y-3">
                    <AccordionHeader title="Frames" id="frame" />
                    {openSection === 'frame' && (
                        <div className="p-4 bg-black/20 border border-t-0 border-white/10 rounded-b-xl -mt-4 pt-6 space-y-4 animate-in fade-in slide-in-from-top-2">
                            <p className="text-xs text-slate-400">Frames make your QR Code stand out, generating more scans.</p>

                            <div className="grid grid-cols-4 md:grid-cols-5 gap-3">
                                {FRAMES.map(f => (
                                    <button
                                        key={f.id}
                                        onClick={() => setFrameType(f.id)}
                                        title={f.label}
                                        className={`aspect-square rounded-xl flex items-center justify-center transition-all ${frameType === f.id ? 'bg-blue-500/20 border-2 border-blue-500 shadow-lg' : 'bg-white/5 border border-white/10 hover:bg-white/10'}`}
                                    >
                                        {f.icon}
                                    </button>
                                ))}
                            </div>

                            {frameType !== 'none' && (
                                <div className="mt-5 pt-4 border-t border-white/10">
                                    <label className="text-xs text-slate-400 mb-2 block">Frame Label Text</label>
                                    <input
                                        type="text"
                                        value={frameText}
                                        onChange={e => setFrameText(e.target.value)}
                                        maxLength={25}
                                        placeholder="SCAN ME"
                                        className="glass-input py-3 font-semibold text-center tracking-wider"
                                    />
                                </div>
                            )}
                        </div>
                    )}
                </div>

                {/* 2. PATTERN & COLOR */}
                <div className="space-y-3">
                    <AccordionHeader title="QR Code Pattern & Colors" id="pattern" />
                    {openSection === 'pattern' && (
                        <div className="p-4 bg-black/20 border border-t-0 border-white/10 rounded-b-xl -mt-4 pt-6 space-y-6 animate-in fade-in slide-in-from-top-2">

                            <div>
                                <p className="text-xs text-slate-400 mb-3 block">Pattern style</p>
                                <div className="flex flex-wrap gap-3">
                                    {[
                                        { id: 'square', icon: <PatternSquareIcon /> },
                                        { id: 'dots', icon: <PatternDotsIcon /> },
                                        { id: 'rounded', icon: <PatternRoundedIcon /> },
                                        { id: 'classy', icon: <div className="font-bold text-xl">✤</div> },
                                    ].map(p => (
                                        <button
                                            key={p.id}
                                            onClick={() => setDotType(p.id as DotType)}
                                            className={`w-14 h-14 rounded-xl flex items-center justify-center transition-all ${dotType === p.id ? 'bg-green-500/20 border-2 border-green-500 text-green-400 shadow-lg' : 'bg-white/5 border border-white/10 hover:bg-white/10 text-slate-300'}`}
                                        >
                                            {p.icon}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            <div className="bg-white/5 p-4 rounded-xl space-y-4">
                                <div className="flex items-center justify-between">
                                    <span className="text-sm font-medium">Use a gradient pattern color</span>
                                    <label className="relative inline-flex items-center cursor-pointer">
                                        <input type="checkbox" className="sr-only peer" checked={useGradient} onChange={(e) => setUseGradient(e.target.checked)} />
                                        <div className="w-11 h-6 bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-green-500"></div>
                                    </label>
                                </div>

                                <div className="flex gap-4">
                                    <div className="flex-1">
                                        <label className="text-xs text-slate-400 mb-1 block">{useGradient ? 'Color 1' : 'Solid Color(s)'}</label>
                                        <div className="flex items-center gap-2 bg-black/40 border border-white/10 rounded-lg p-1">
                                            <input type="color" value={fgColor} onChange={(e) => setFgColor(e.target.value)} className="w-8 h-8 rounded bg-transparent border-0 cursor-pointer" />
                                            <span className="text-xs text-slate-300 uppercase">{fgColor}</span>
                                        </div>
                                    </div>

                                    {useGradient && (
                                        <div className="flex-1 animate-in fade-in">
                                            <label className="text-xs text-slate-400 mb-1 block">Color 2</label>
                                            <div className="flex items-center gap-2 bg-black/40 border border-white/10 rounded-lg p-1">
                                                <input type="color" value={fgColor2} onChange={(e) => setFgColor2(e.target.value)} className="w-8 h-8 rounded bg-transparent border-0 cursor-pointer" />
                                                <span className="text-xs text-slate-300 uppercase">{fgColor2}</span>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            </div>

                            <div>
                                <p className="text-xs text-slate-400 mb-2 block">Background Color</p>
                                <div className="flex items-center gap-2 bg-black/40 border border-white/10 rounded-lg p-1 w-1/2">
                                    <input type="color" value={bgColor} onChange={(e) => setBgColor(e.target.value)} className="w-8 h-8 rounded bg-transparent border-0 cursor-pointer" />
                                    <span className="text-xs text-slate-300 uppercase">{bgColor}</span>
                                </div>
                            </div>

                        </div>
                    )}
                </div>

                {/* 3. CORNERS */}
                <div className="space-y-3">
                    <AccordionHeader title="QR Code Corners" id="corners" />
                    {openSection === 'corners' && (
                        <div className="p-4 bg-black/20 border border-t-0 border-white/10 rounded-b-xl -mt-4 pt-6 space-y-6 animate-in fade-in slide-in-from-top-2">
                            <div className="grid grid-cols-2 gap-6">

                                <div>
                                    <p className="text-xs text-slate-400 mb-3 block">Frame style (Outer Square)</p>
                                    <div className="flex flex-wrap gap-2">
                                        {[
                                            { id: 'square', icon: <CornerSquareIcon /> },
                                            { id: 'extra-rounded', icon: <CornerRoundedIcon /> },
                                            { id: 'dot', icon: <CornerDotIcon /> },
                                        ].map(p => (
                                            <button
                                                key={p.id}
                                                onClick={() => setCornerSquareType(p.id as CornerSquareType)}
                                                className={`w-12 h-12 rounded-xl flex items-center justify-center transition-all ${cornerSquareType === p.id ? 'bg-green-500/20 border-2 border-green-500 text-green-400 shadow-lg' : 'bg-white/5 border border-white/10 hover:bg-white/10 text-slate-300'}`}
                                            >
                                                {p.icon}
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                <div>
                                    <p className="text-xs text-slate-400 mb-3 block">Dot style (Inner Dot)</p>
                                    <div className="flex flex-wrap gap-2">
                                        {[
                                            { id: 'square', icon: <div className="w-4 h-4 bg-current"></div> },
                                            { id: 'dot', icon: <div className="w-4 h-4 rounded-full bg-current"></div> },
                                        ].map(p => (
                                            <button
                                                key={p.id}
                                                onClick={() => setCornerDotType(p.id as CornerDotType)}
                                                className={`w-12 h-12 rounded-xl flex items-center justify-center transition-all ${cornerDotType === p.id ? 'bg-green-500/20 border-2 border-green-500 text-green-400 shadow-lg' : 'bg-white/5 border border-white/10 hover:bg-white/10 text-slate-300'}`}
                                            >
                                                {p.icon}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}
                </div>

                {/* 4. LOGO */}
                <div className="space-y-3">
                    <AccordionHeader title="Add Logo" id="logo" />
                    {openSection === 'logo' && (
                        <div className="p-4 bg-black/20 border border-t-0 border-white/10 rounded-b-xl -mt-4 pt-6 animate-in fade-in slide-in-from-top-2">
                            <p className="text-xs text-slate-400 mb-4 block">Make your QR code unique by adding your logo.</p>
                            {!logoBase64 ? (
                                <label className="flex flex-col items-center justify-center p-8 border-2 border-dashed border-white/20 rounded-xl hover:border-blue-400 hover:bg-white/5 transition-all cursor-pointer">
                                    <Upload className="w-8 h-8 text-slate-400 mb-3" />
                                    <span className="text-sm font-medium text-slate-200">Upload Image</span>
                                    <span className="text-xs text-slate-500 mt-1">PNG, JPG up to 2MB</span>
                                    <input type="file" accept="image/*" onChange={handleLogoUpload} className="hidden" />
                                </label>
                            ) : (
                                <div className="flex items-center justify-between p-4 glass-card bg-black/30 border-white/10">
                                    <div className="flex items-center gap-4">
                                        <img src={logoBase64} alt="Logo" className="w-12 h-12 rounded bg-white object-contain border border-white/20" />
                                        <span className="text-sm text-green-400 font-medium tracking-wide border border-green-500/30 bg-green-500/10 px-3 py-1 rounded-full flex items-center gap-2"><Check className="w-3 h-3" /> Logo Applied</span>
                                    </div>
                                    <button onClick={() => setLogoBase64(null)} className="p-3 text-red-400 hover:bg-red-400/20 hover:text-red-300 rounded-xl transition-colors shrink-0">
                                        <Trash2 className="w-5 h-5" />
                                    </button>
                                </div>
                            )}
                        </div>
                    )}
                </div>

            </div>

            {/* STICKY RIGHT PREVIEW PANEL */}
            <div className="lg:w-[400px] shrink-0 lg:sticky lg:top-8 flex flex-col items-center space-y-6 self-start z-10 w-full mb-10">

                <div className="flex items-center gap-2 font-semibold text-lg bg-green-500/10 text-green-400 border border-green-500/20 px-6 py-2 rounded-full mb-2">
                    <div className="w-2 h-2 rounded-full bg-green-500 animate-pulse"></div>
                    Live Preview
                </div>

                <div className="p-6 rounded-3xl flex items-center justify-center w-full relative bg-slate-100/5 border border-white/5 shadow-2xl backdrop-blur-3xl min-h-[400px]">

                    {/* Export Wrapper - Kept stable in DOM with dynamic CSS injected */}
                    <div
                        ref={frameRef}
                        className="relative flex flex-col items-center justify-center transition-all bg-transparent w-full px-2 py-4"
                    >
                        {/* THE ACTUAL MAGIC CONDITIONAL WRAPPER STYLED VIA INLINE CSS */}
                        <div
                            className="relative flex flex-col items-center justify-center shadow-2xl transition-all duration-300"
                            style={getFrameWrapperStyle()}
                        >

                            {/* iPhone Notch */}
                            {frameType === 'phone' && (
                                <div className="w-24 h-6 bg-slate-800 rounded-b-2xl absolute top-0 left-1/2 -translate-x-1/2 z-10 flex justify-center items-center">
                                    <div className="w-12 h-1.5 bg-slate-900 rounded-full"></div>
                                </div>
                            )}

                            {/* Clipboard Top */}
                            {frameType === 'clipboard' && (
                                <div className="w-24 h-6 bg-slate-300 rounded-t-lg absolute -top-5 left-1/2 -translate-x-1/2 z-10 border-2 border-slate-400"></div>
                            )}

                            {/* Monitor Stand */}
                            {frameType === 'monitor' && (
                                <div className="w-20 h-8 bg-slate-400 absolute -bottom-[32px] left-1/2 -translate-x-1/2 z-0 border-x border-slate-500 flex items-end justify-center">
                                    <div className="w-32 h-2 bg-slate-600 rounded-t-full absolute -bottom-[2px]"></div>
                                </div>
                            )}

                            {/* Top Text Overlays */}
                            {frameType.startsWith('top-') && (
                                <div className="absolute top-0 w-full flex items-center justify-center -mt-8 text-black font-bold tracking-widest z-10">
                                    {frameText}
                                </div>
                            )}

                            {frameType === 'ticket' && (
                                <div className="w-full flex items-center justify-center text-slate-800 font-bold tracking-widest mb-3 uppercase border-b-2 border-dashed border-slate-400 pb-2">
                                    {frameText}
                                </div>
                            )}

                            {/* ------------------------------------- */}
                            {/* STABLE QR CANVAS REF CONTAINER ALWAYS LIVES HERE! */}
                            <div className="bg-transparent rounded-xl relative z-20 flex items-center justify-center pointer-events-none p-2 w-[220px] h-[220px]">
                                <div ref={qrRef} className="rounded-md overflow-hidden relative z-20" style={{ backgroundColor: bgColor }} />
                            </div>
                            {/* ------------------------------------- */}

                            {/* Bottom Text Overlays */}
                            {frameType.startsWith('bottom-') && (
                                <div className="absolute bottom-0 w-full flex flex-col justify-end text-black font-bold tracking-widest z-10 items-center h-10 pb-[10px]">
                                    {frameText}
                                </div>
                            )}

                            {frameType === 'polaroid' && (
                                <div className="w-full text-center text-slate-800 font-handwriting font-medium text-2xl mt-4 z-10">
                                    {frameText}
                                </div>
                            )}

                            {frameType === 'badge' && (
                                <div className="w-full text-center text-slate-800 font-black tracking-tighter text-sm mt-4 uppercase z-10 bg-white/80 py-1 rounded shadow-sm">
                                    {frameText}
                                </div>
                            )}

                            {frameType === 'phone' && (
                                <>
                                    <div className="w-full text-center text-white font-medium text-sm mt-6 opacity-90 z-10 tracking-wide">{frameText}</div>
                                    <div className="w-1/3 h-1.5 bg-white/30 rounded-full absolute bottom-2 left-1/2 -translate-x-1/2 z-10"></div>
                                </>
                            )}

                            {getTooltipArrow()}
                        </div>
                    </div>

                </div>

                <div className="grid grid-cols-2 gap-3 w-full">
                    <button onClick={() => downloadImage('png')} className="glass-button flex items-center justify-center gap-2 hover:bg-green-500/20 hover:text-green-400">
                        <Download className="w-5 h-5" /> Download PNG
                    </button>
                    <button onClick={() => downloadImage('jpeg')} className="glass-button flex items-center justify-center gap-2 hover:bg-blue-500/20 hover:text-blue-400">
                        <Download className="w-5 h-5" /> Download JPEG
                    </button>
                </div>
            </div>

        </div>
    );
}
