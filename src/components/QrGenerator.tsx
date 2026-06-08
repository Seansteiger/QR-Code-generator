'use client';

import { useState, useRef, useEffect } from 'react';
import QRCodeStyling, { DotType, CornerSquareType, CornerDotType } from 'qr-code-styling';
import { 
    Download, Upload, Trash2, Lock, Check, ChevronDown, ChevronUp,
    Link as LinkIcon, Wifi, User, FileText, AlertTriangle, Activity, 
    Smartphone, Monitor, RefreshCw, BarChart2, CheckCircle2, Copy, Sparkles
} from 'lucide-react';
import { toPng, toJpeg } from 'html-to-image';

// ---- FRAME STYLES ----
const FRAMES = [
    { id: 'none', label: 'None', icon: <div className="w-8 h-8 rounded border-2 border-slate-400 flex items-center justify-center relative"><div className="w-10 h-0.5 bg-slate-400 rotate-45 absolute"></div></div> },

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
    // Content Type state
    const [contentType, setContentType] = useState<'url' | 'wifi' | 'vcard' | 'text'>('url');

    // Content specific states
    const [urlInput, setUrlInput] = useState('https://jozistudenthub.co.za/');
    const [wifiSsid, setWifiSsid] = useState('');
    const [wifiPassword, setWifiPassword] = useState('');
    const [wifiEncryption, setWifiEncryption] = useState<'WPA' | 'WEP' | 'nopass'>('WPA');
    const [vcardFirst, setVcardFirst] = useState('');
    const [vcardLast, setVcardLast] = useState('');
    const [vcardMobile, setVcardMobile] = useState('');
    const [vcardEmail, setVcardEmail] = useState('');
    const [vcardOrg, setVcardOrg] = useState('');
    const [vcardWeb, setVcardWeb] = useState('');
    const [textInput, setTextInput] = useState('');

    // Dynamic QR states
    const [isDynamic, setIsDynamic] = useState(false);
    const [simulatedShortUrl] = useState('https://qr.tools/dyn-abcd');
    const [dynamicDestInput, setDynamicDestInput] = useState('https://jozistudenthub.co.za/');
    const [simulatedDestination, setSimulatedDestination] = useState('https://jozistudenthub.co.za/');
    const [isDestUpdating, setIsDestUpdating] = useState(false);
    const [destUpdateMessage, setDestUpdateMessage] = useState('');

    // Customization State
    const [useGradient, setUseGradient] = useState(false);
    const [fgColor, setFgColor] = useState('#000000');
    const [fgColor2, setFgColor2] = useState('#3b82f6');
    const [gradientAngle, setGradientAngle] = useState(0); // in degrees
    const [bgColor, setBgColor] = useState('#ffffff');

    // Isolated Eye colors
    const [customEyeColors, setCustomEyeColors] = useState(false);
    const [eyeFrameColor, setEyeFrameColor] = useState('#1e3a8a');
    const [eyeBallColor, setEyeBallColor] = useState('#3b82f6');

    // Shapes
    const [dotType, setDotType] = useState<DotType>('square');
    const [cornerSquareType, setCornerSquareType] = useState<CornerSquareType>('square');
    const [cornerDotType, setCornerDotType] = useState<CornerDotType>('square');

    // Logo settings
    const [logoBase64, setLogoBase64] = useState<string | null>(null);
    const [logoScale, setLogoScale] = useState(0.15); // Capped at 20% (0.2)
    const [hideLogoBackground, setHideLogoBackground] = useState(true);

    // Frame State
    const [frameType, setFrameType] = useState<string>('phone');
    const [frameText, setFrameText] = useState('SCAN ME');

    // Accordion State
    const [openSection, setOpenSection] = useState<string>('content'); // 'content', 'frame', 'pattern', 'corners', 'logo'

    // Lock State
    const [password, setPassword] = useState('');
    const [lockedUrl, setLockedUrl] = useState<string | null>(null);
    const [isLocking, setIsLocking] = useState(false);
    const [lockError, setLockError] = useState('');

    // Refs
    const qrRef = useRef<HTMLDivElement>(null);
    const frameRef = useRef<HTMLDivElement>(null);
    const [copiedShortUrl, setCopiedShortUrl] = useState(false);

    // Instantiate qr-code-styling (once)
    const [qrCode] = useState<QRCodeStyling>(() => {
        if (typeof window !== 'undefined') {
            return new QRCodeStyling({
                width: 210,
                height: 210,
                type: 'svg',
                imageOptions: { hideBackgroundDots: true, imageSize: 0.15, margin: 4 },
                dotsOptions: { color: '#000000', type: 'square' },
                backgroundOptions: { color: '#ffffff' },
                cornersSquareOptions: { type: 'square', color: '#000000' },
                cornersDotOptions: { type: 'square', color: '#000000' }
            });
        }
        return null as any;
    });

    useEffect(() => {
        // Append client side once stabilized
        if (qrRef.current && !qrRef.current.hasChildNodes() && qrCode) {
            qrCode.append(qrRef.current);
        }
    }, [qrCode]);

    // Construct raw QR payload
    const getPayload = () => {
        if (isDynamic) {
            return simulatedShortUrl;
        }

        switch (contentType) {
            case 'url': {
                let formatted = urlInput.trim();
                if (formatted && !/^https?:\/\//i.test(formatted)) {
                    formatted = 'https://' + formatted;
                }
                return formatted || 'https://example.com';
            }
            case 'wifi': {
                // Format: WIFI:S:SSID;T:WPA;P:PASSWORD;H:false;;
                const ssid = wifiSsid.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/:/g, '\\:').replace(/,/g, '\\,');
                const pass = wifiPassword.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/:/g, '\\:').replace(/,/g, '\\,');
                return `WIFI:S:${ssid};T:${wifiEncryption};P:${wifiEncryption !== 'nopass' ? pass : ''};H:false;;`;
            }
            case 'vcard': {
                // RFC VCard standard
                return [
                    'BEGIN:VCARD',
                    'VERSION:3.0',
                    `N:${vcardLast || ''};${vcardFirst || ''};;;`,
                    `FN:${vcardFirst || ''} ${vcardLast || ''}`.trim(),
                    vcardOrg ? `ORG:${vcardOrg}` : '',
                    vcardMobile ? `TEL;TYPE=CELL:${vcardMobile}` : '',
                    vcardEmail ? `EMAIL:${vcardEmail}` : '',
                    vcardWeb ? `URL:${vcardWeb}` : '',
                    'END:VCARD'
                ].filter(Boolean).join('\n');
            }
            case 'text':
            default:
                return textInput || ' ';
        }
    };

    // Update QR Code styling options in real-time
    useEffect(() => {
        if (!qrCode) return;

        const dotsOptions: any = { type: dotType };
        if (useGradient) {
            dotsOptions.gradient = {
                type: 'linear',
                rotation: (gradientAngle * Math.PI) / 180,
                colorStops: [{ offset: 0, color: fgColor }, { offset: 1, color: fgColor2 }]
            };
        } else {
            dotsOptions.color = fgColor;
        }

        const cornersSquareOptions: any = { type: cornerSquareType };
        const cornersDotOptions: any = { type: cornerDotType };

        if (customEyeColors) {
            cornersSquareOptions.color = eyeFrameColor;
            cornersDotOptions.color = eyeBallColor;
        } else {
            cornersSquareOptions.color = fgColor;
            cornersDotOptions.color = fgColor;
        }

        const payload = getPayload();

        qrCode.update({
            data: lockedUrl || payload,
            dotsOptions,
            backgroundOptions: { color: bgColor },
            cornersSquareOptions,
            cornersDotOptions,
            imageOptions: {
                hideBackgroundDots: hideLogoBackground,
                imageSize: logoScale,
                margin: 4
            },
            image: logoBase64 || undefined
        });
    }, [
        urlInput, wifiSsid, wifiPassword, wifiEncryption,
        vcardFirst, vcardLast, vcardMobile, vcardEmail, vcardOrg, vcardWeb,
        textInput, contentType, isDynamic, simulatedShortUrl,
        fgColor, fgColor2, useGradient, gradientAngle, bgColor,
        customEyeColors, eyeFrameColor, eyeBallColor,
        dotType, cornerSquareType, cornerDotType,
        logoBase64, logoScale, hideLogoBackground,
        lockedUrl, qrCode
    ]);

    // Contrast warnings calculator (WCAG compliance)
    const getLuminance = (hex: string) => {
        const cleanHex = hex.replace('#', '');
        if (cleanHex.length !== 6) return 0;
        const r = parseInt(cleanHex.substring(0, 2), 16) / 255;
        const g = parseInt(cleanHex.substring(2, 4), 16) / 255;
        const b = parseInt(cleanHex.substring(4, 6), 16) / 255;

        const a = [r, g, b].map(v => {
            return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
        });

        return a[0] * 0.2126 + a[1] * 0.7152 + a[2] * 0.0722;
    };

    const getContrastRatio = (color1: string, color2: string) => {
        const l1 = getLuminance(color1);
        const l2 = getLuminance(color2);
        const lighter = Math.max(l1, l2);
        const darker = Math.min(l1, l2);
        return (lighter + 0.05) / (darker + 0.05);
    };

    const contrastRatio1 = getContrastRatio(fgColor, bgColor);
    const contrastRatio2 = useGradient ? getContrastRatio(fgColor2, bgColor) : contrastRatio1;
    const eyeFrameContrast = customEyeColors ? getContrastRatio(eyeFrameColor, bgColor) : contrastRatio1;
    const eyeBallContrast = customEyeColors ? getContrastRatio(eyeBallColor, bgColor) : contrastRatio1;

    const minContrast = Math.min(contrastRatio1, contrastRatio2, eyeFrameContrast, eyeBallContrast);
    const isUnreadable = minContrast < 2.5; // QR codes require ~2.5 - 3.0 minimum contrast to read reliably

    const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (file) {
            if (file.size > 2 * 1024 * 1024) return alert("Logo size should be under 2MB");
            const reader = new FileReader();
            reader.onload = (event) => setLogoBase64(event.target?.result as string);
            reader.readAsDataURL(file);
        }
    };

    const copyShortUrl = () => {
        navigator.clipboard.writeText(simulatedShortUrl);
        setCopiedShortUrl(true);
        setTimeout(() => setCopiedShortUrl(false), 2000);
    };

    // Trigger simulated dynamic URL destination change
    const handleUpdateDestination = (e: React.FormEvent) => {
        e.preventDefault();
        setIsDestUpdating(true);
        setDestUpdateMessage('');

        setTimeout(() => {
            setSimulatedDestination(dynamicDestInput);
            setIsDestUpdating(false);
            setDestUpdateMessage('Destination URL successfully rerouted! The QR code graphics remain identical.');
            setTimeout(() => setDestUpdateMessage(''), 4000);
        }, 800);
    };

    // Download QR Code Mockup Frame
    const downloadMockup = async (format: 'png' | 'jpeg') => {
        if (!frameRef.current) return;
        try {
            await toPng(frameRef.current, { cacheBust: true }); // Warmup pass
            const dataUrl = format === 'png'
                ? await toPng(frameRef.current, { cacheBust: true, pixelRatio: 2.5 })
                : await toJpeg(frameRef.current, { cacheBust: true, pixelRatio: 2.5, quality: 0.96, backgroundColor: bgColor });

            const a = document.createElement('a');
            a.href = dataUrl;
            a.download = `qr-mockup-${Date.now()}.${format}`;
            a.click();
        } catch (e) {
            console.error('Error rendering mockup image', e);
            alert('Failed to generate mockup image.');
        }
    };

    // High resolution standalone exports
    const downloadStandalone = async (format: 'png' | 'svg') => {
        if (!qrCode) return;
        try {
            const dotsOptions: any = { type: dotType };
            if (useGradient) {
                dotsOptions.gradient = {
                    type: 'linear',
                    rotation: (gradientAngle * Math.PI) / 180,
                    colorStops: [{ offset: 0, color: fgColor }, { offset: 1, color: fgColor2 }]
                };
            } else {
                dotsOptions.color = fgColor;
            }

            const cornersSquareOptions: any = { type: cornerSquareType };
            const cornersDotOptions: any = { type: cornerDotType };

            if (customEyeColors) {
                cornersSquareOptions.color = eyeFrameColor;
                cornersDotOptions.color = eyeBallColor;
            } else {
                cornersSquareOptions.color = fgColor;
                cornersDotOptions.color = fgColor;
            }

            // High res output configuration (2000x2000px)
            const exportQr = new QRCodeStyling({
                width: 2000,
                height: 2000,
                type: format === 'svg' ? 'svg' : 'canvas',
                data: lockedUrl || getPayload(),
                dotsOptions,
                backgroundOptions: { color: bgColor },
                cornersSquareOptions,
                cornersDotOptions,
                imageOptions: {
                    hideBackgroundDots: hideLogoBackground,
                    imageSize: logoScale,
                    margin: 4
                },
                image: logoBase64 || undefined
            });

            await exportQr.download({
                name: `qr-export-${Date.now()}`,
                extension: format
            });
        } catch (e) {
            console.error('Export failed', e);
            alert('Export failed.');
        }
    };

    const handleLockData = async () => {
        const payload = getPayload();
        if (!payload) return;
        if (!payload.startsWith('http')) return setLockError('Only actual URLs can be locked (must start with http)');
        setIsLocking(true);
        setLockError('');

        try {
            const res = await fetch('/api/shorten', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ url: payload, password })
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

    // CSS Styling utilities for interactive preview frames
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
            base = { ...base, backgroundColor: '#f8fafc', padding: '1.25rem', paddingBottom: '3.5rem', boxShadow: '0 20px 40px -10px rgba(0, 0, 0, 0.3)' };
        } else if (frameType === 'phone') {
            base = { ...base, backgroundColor: '#0f172a', padding: '0.85rem', paddingTop: '2.5rem', paddingBottom: '3.5rem', borderTopWidth: 10, borderRightWidth: 10, borderBottomWidth: 10, borderLeftWidth: 10, borderRadius: '2.5rem', borderColor: '#1e293b' };
        } else if (frameType === 'badge') {
            base = { ...base, backgroundColor: bgColor, padding: '1.5rem', borderTopWidth: 6, borderRightWidth: 6, borderBottomWidth: 6, borderLeftWidth: 6, borderRadius: '9999px', aspectRatio: '1/1' };
        } else if (frameType === 'ticket') {
            base = { ...base, backgroundColor: bgColor, padding: '1.25rem', borderTopWidth: 2, borderRightWidth: 2, borderBottomWidth: 2, borderLeftWidth: 2, borderStyle: 'dashed', borderRadius: '0.5rem' };
        } else if (frameType === 'monitor') {
            base = { ...base, backgroundColor: '#e2e8f0', padding: '0.75rem', paddingTop: '1.25rem', paddingBottom: '2.25rem', borderTopWidth: 4, borderRightWidth: 4, borderBottomWidth: 4, borderLeftWidth: 4, borderRadius: '0.75rem', borderTopColor: '#94a3b8', borderRightColor: '#94a3b8', borderBottomColor: '#94a3b8', borderLeftColor: '#94a3b8' };
        } else if (frameType === 'clipboard') {
            base = { ...base, backgroundColor: '#cbd5e1', padding: '1.25rem', paddingTop: '3rem', borderTopWidth: 2, borderRightWidth: 2, borderBottomWidth: 2, borderLeftWidth: 2, borderRadius: '0.75rem', borderColor: '#94a3b8' };
        } else {
            base = { ...base, backgroundColor: 'transparent' };
        }

        return base;
    };

    const getTooltipArrow = () => {
        if (frameType === 'bottom-tooltip') {
            return <div className="absolute -bottom-[20px] left-1/2 -translate-x-1/2 w-8 h-8 rotate-45 z-0 animate-in fade-in" style={{ backgroundColor: bgColor, borderBottom: `4px solid ${fgColor}`, borderRight: `4px solid ${fgColor}` }}></div>;
        }
        if (frameType === 'top-tooltip') {
            return <div className="absolute -top-[20px] left-1/2 -translate-x-1/2 w-8 h-8 rotate-45 z-0 animate-in fade-in" style={{ backgroundColor: bgColor, borderTop: `4px solid ${fgColor}`, borderLeft: `4px solid ${fgColor}` }}></div>;
        }
        return null;
    };

    const AccordionHeader = ({ title, id, activeIcon }: { title: string, id: string, activeIcon?: React.ReactNode }) => (
        <button
            onClick={() => toggleSection(id)}
            className={`w-full flex items-center justify-between p-4 bg-white/5 hover:bg-white/10 border border-white/10 rounded-xl transition-all font-semibold ${openSection === id ? 'border-brand-500/50 bg-brand-500/5' : ''}`}
        >
            <span className="flex items-center gap-2">
                {activeIcon}
                {title}
            </span>
            {openSection === id ? <ChevronUp className="w-5 h-5 text-slate-400" /> : <ChevronDown className="w-5 h-5 text-slate-400" />}
        </button>
    );

    return (
        <div className="flex flex-col lg:flex-row gap-8 items-start relative">

            {/* Scrollable Left Settings Panel */}
            <div className="flex-1 w-full space-y-6 lg:pb-32">
                
                {/* Header Customization Toggles */}
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-black/40 border border-white/5 rounded-2xl p-4">
                    <div>
                        <h2 className="text-xl font-bold flex items-center gap-2">
                            <span>Campaign Routing</span>
                        </h2>
                        <p className="text-xs text-slate-400 mt-1">Select between static offline files or trackable dynamic links.</p>
                    </div>

                    <div className="flex bg-white/5 p-1 rounded-xl border border-white/10 w-full sm:w-auto">
                        <button
                            type="button"
                            onClick={() => {
                                setIsDynamic(false);
                                setLockedUrl(null);
                            }}
                            className={`flex-1 sm:flex-none text-xs font-semibold px-4 py-2 rounded-lg transition-all ${!isDynamic ? 'bg-blue-600/30 text-blue-300 border border-blue-500/50' : 'text-slate-400 hover:text-slate-200'}`}
                        >
                            Static QR
                        </button>
                        <button
                            type="button"
                            onClick={() => {
                                setIsDynamic(true);
                                setLockedUrl(null);
                            }}
                            className={`flex-1 sm:flex-none text-xs font-semibold px-4 py-2 rounded-lg transition-all ${isDynamic ? 'bg-purple-600/30 text-purple-300 border border-purple-500/50' : 'text-slate-400 hover:text-slate-200'}`}
                        >
                            Dynamic Tracking QR
                        </button>
                    </div>
                </div>

                {/* --- ACCORDIONS --- */}

                {/* 1. CONTENT ENGINE (only relevant if Static or Dynamic) */}
                <div className="space-y-3">
                    <AccordionHeader title="Content Input Type" id="content" activeIcon={<FileText className="w-4 h-4 text-emerald-400" />} />
                    {openSection === 'content' && (
                        <div className="p-5 bg-black/20 border border-t-0 border-white/10 rounded-b-xl -mt-4 pt-6 space-y-6 animate-in fade-in slide-in-from-top-2">
                            
                            {!isDynamic ? (
                                <>
                                    {/* Static Content Toggles */}
                                    <div className="grid grid-cols-4 gap-2">
                                        {[
                                            { id: 'url', label: 'URL', icon: <LinkIcon className="w-4 h-4" /> },
                                            { id: 'wifi', label: 'Wi-Fi', icon: <Wifi className="w-4 h-4" /> },
                                            { id: 'vcard', label: 'vCard', icon: <User className="w-4 h-4" /> },
                                            { id: 'text', label: 'Text', icon: <FileText className="w-4 h-4" /> },
                                        ].map(tab => (
                                            <button
                                                key={tab.id}
                                                type="button"
                                                onClick={() => {
                                                    setContentType(tab.id as any);
                                                    setLockedUrl(null);
                                                }}
                                                className={`flex flex-col items-center justify-center p-3 rounded-xl border transition-all gap-1.5 ${contentType === tab.id ? 'bg-emerald-500/10 border-emerald-500/50 text-emerald-400 shadow-md' : 'bg-white/5 border-white/10 text-slate-400 hover:bg-white/10 hover:text-slate-200'}`}
                                            >
                                                {tab.icon}
                                                <span className="text-[10px] font-bold tracking-wide">{tab.label}</span>
                                            </button>
                                        ))}
                                    </div>

                                    {/* Content Input Form Switcher */}
                                    <div className="pt-2">
                                        {contentType === 'url' && (
                                            <div className="space-y-2 animate-in fade-in duration-200">
                                                <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider">Destination URL</label>
                                                <input
                                                    type="text"
                                                    className="glass-input"
                                                    value={urlInput}
                                                    onChange={(e) => setUrlInput(e.target.value)}
                                                    placeholder="example.com"
                                                />
                                                <p className="text-[10px] text-slate-500">Auto-validates with https:// prefix during execution.</p>
                                            </div>
                                        )}

                                        {contentType === 'wifi' && (
                                            <div className="space-y-4 animate-in fade-in duration-200">
                                                <div className="grid grid-cols-2 gap-4">
                                                    <div className="space-y-1.5">
                                                        <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider">SSID (Network Name)</label>
                                                        <input
                                                            type="text"
                                                            className="glass-input text-sm py-2"
                                                            value={wifiSsid}
                                                            onChange={(e) => setWifiSsid(e.target.value)}
                                                            placeholder="Home_WiFi"
                                                        />
                                                    </div>
                                                    <div className="space-y-1.5">
                                                        <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider">Password</label>
                                                        <input
                                                            type="password"
                                                            className="glass-input text-sm py-2"
                                                            value={wifiPassword}
                                                            onChange={(e) => setWifiPassword(e.target.value)}
                                                            placeholder="WPA Password"
                                                            disabled={wifiEncryption === 'nopass'}
                                                        />
                                                    </div>
                                                </div>
                                                <div className="space-y-2">
                                                    <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider">Security Type</label>
                                                    <div className="flex gap-2">
                                                        {(['WPA', 'WEP', 'nopass'] as const).map((enc) => (
                                                            <button
                                                                key={enc}
                                                                type="button"
                                                                onClick={() => setWifiEncryption(enc)}
                                                                className={`flex-1 py-2 rounded-xl text-xs font-medium border transition-all ${wifiEncryption === enc ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-400' : 'bg-white/5 border-white/10 text-slate-400 hover:text-slate-200'}`}
                                                            >
                                                                {enc === 'WPA' ? 'WPA/WPA2' : enc === 'WEP' ? 'WEP' : 'Unsecured'}
                                                            </button>
                                                        ))}
                                                    </div>
                                                </div>
                                            </div>
                                        )}

                                        {contentType === 'vcard' && (
                                            <div className="space-y-3 animate-in fade-in duration-200">
                                                <div className="grid grid-cols-2 gap-3">
                                                    <div>
                                                        <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">First Name</label>
                                                        <input type="text" className="glass-input text-sm py-2" value={vcardFirst} onChange={e => setVcardFirst(e.target.value)} placeholder="Jane" />
                                                    </div>
                                                    <div>
                                                        <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Last Name</label>
                                                        <input type="text" className="glass-input text-sm py-2" value={vcardLast} onChange={e => setVcardLast(e.target.value)} placeholder="Doe" />
                                                    </div>
                                                </div>
                                                <div className="grid grid-cols-2 gap-3">
                                                    <div>
                                                        <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Mobile</label>
                                                        <input type="tel" className="glass-input text-sm py-2" value={vcardMobile} onChange={e => setVcardMobile(e.target.value)} placeholder="+1 (555) 0192" />
                                                    </div>
                                                    <div>
                                                        <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Email</label>
                                                        <input type="email" className="glass-input text-sm py-2" value={vcardEmail} onChange={e => setVcardEmail(e.target.value)} placeholder="jane@doe.com" />
                                                    </div>
                                                </div>
                                                <div className="grid grid-cols-2 gap-3">
                                                    <div>
                                                        <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Company</label>
                                                        <input type="text" className="glass-input text-sm py-2" value={vcardOrg} onChange={e => setVcardOrg(e.target.value)} placeholder="ACME Labs" />
                                                    </div>
                                                    <div>
                                                        <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Website</label>
                                                        <input type="text" className="glass-input text-sm py-2" value={vcardWeb} onChange={e => setVcardWeb(e.target.value)} placeholder="www.example.com" />
                                                    </div>
                                                </div>
                                            </div>
                                        )}

                                        {contentType === 'text' && (
                                            <div className="space-y-2 animate-in fade-in duration-200">
                                                <div className="flex justify-between items-center mb-1">
                                                    <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider">Plain Text</label>
                                                    <span className="text-[10px] text-slate-500 font-bold">{textInput.length} chars</span>
                                                </div>
                                                <textarea
                                                    className="glass-input h-24 text-sm resize-none"
                                                    value={textInput}
                                                    onChange={e => setTextInput(e.target.value)}
                                                    placeholder="Type plain text to encode inside QR code..."
                                                />
                                            </div>
                                        )}
                                    </div>
                                </>
                            ) : (
                                <div className="space-y-4 animate-in fade-in">
                                    <div className="bg-purple-950/20 border border-purple-500/20 rounded-xl p-4 space-y-3">
                                        <h3 className="text-sm font-semibold text-purple-300 flex items-center gap-1.5">
                                            <Activity className="w-4 h-4 animate-pulse text-purple-400" />
                                            Dynamic Redirection Dashboard
                                        </h3>
                                        <p className="text-xs text-slate-400">
                                            Dynamic QRs point to a trackable short URL. You can change where this link redirects at any time without updating the QR artwork.
                                        </p>

                                        <div className="space-y-3 pt-2">
                                            <div className="space-y-1">
                                                <label className="block text-[10px] font-bold text-purple-300 uppercase">Simulated Short URL (Encoded in QR)</label>
                                                <div className="flex items-center gap-2">
                                                    <input
                                                        type="text"
                                                        readOnly
                                                        className="glass-input text-xs font-mono py-2 bg-black/60 border-purple-500/20 text-purple-200 cursor-not-allowed flex-1"
                                                        value={simulatedShortUrl}
                                                    />
                                                    <button
                                                        type="button"
                                                        onClick={copyShortUrl}
                                                        className="p-2.5 bg-white/5 border border-white/10 hover:bg-white/10 rounded-xl text-slate-300 transition-colors"
                                                    >
                                                        {copiedShortUrl ? <Check className="w-4 h-4 text-green-400" /> : <Copy className="w-4 h-4" />}
                                                    </button>
                                                </div>
                                            </div>

                                            <form onSubmit={handleUpdateDestination} className="space-y-2 pt-2 border-t border-white/5">
                                                <label className="block text-[10px] font-bold text-slate-400 uppercase">Target Redirect Destination</label>
                                                <div className="flex gap-2">
                                                    <input
                                                        type="url"
                                                        required
                                                        className="glass-input text-xs py-2 flex-1"
                                                        value={dynamicDestInput}
                                                        onChange={(e) => setDynamicDestInput(e.target.value)}
                                                        placeholder="https://mycompany.com/landing"
                                                    />
                                                    <button
                                                        type="submit"
                                                        disabled={isDestUpdating}
                                                        className="px-4 py-2 bg-purple-600 hover:bg-purple-500 disabled:opacity-50 text-white text-xs font-bold rounded-xl transition-all flex items-center gap-1 shrink-0"
                                                    >
                                                        {isDestUpdating ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : 'Update Target'}
                                                    </button>
                                                </div>
                                            </form>

                                            {destUpdateMessage && (
                                                <div className="p-3 bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-[11px] rounded-lg flex items-center gap-2 animate-in fade-in zoom-in-95">
                                                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                                                    <span>{destUpdateMessage}</span>
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            )}

                        </div>
                    )}
                </div>

                {/* 2. FRAMES */}
                <div className="space-y-3">
                    <AccordionHeader title="Mockup Frames" id="frame" activeIcon={<Monitor className="w-4 h-4 text-blue-400" />} />
                    {openSection === 'frame' && (
                        <div className="p-5 bg-black/20 border border-t-0 border-white/10 rounded-b-xl -mt-4 pt-6 space-y-4 animate-in fade-in slide-in-from-top-2">
                            <p className="text-xs text-slate-400">Select an interactive shell to frame the live QR rendering.</p>

                            <div className="grid grid-cols-4 md:grid-cols-5 gap-3">
                                {FRAMES.map(f => (
                                    <button
                                        key={f.id}
                                        onClick={() => setFrameType(f.id)}
                                        title={f.label}
                                        className={`aspect-square rounded-xl flex items-center justify-center transition-all ${frameType === f.id ? 'bg-blue-500/20 border-2 border-blue-500 shadow-lg scale-95' : 'bg-white/5 border border-white/10 hover:bg-white/10'}`}
                                    >
                                        {f.icon}
                                    </button>
                                ))}
                            </div>

                            {frameType !== 'none' && (
                                <div className="mt-4 pt-3 border-t border-white/5">
                                    <label className="text-xs font-semibold text-slate-400 mb-1.5 block">Frame Heading Label</label>
                                    <input
                                        type="text"
                                        value={frameText}
                                        onChange={e => setFrameText(e.target.value)}
                                        maxLength={25}
                                        placeholder="SCAN ME"
                                        className="glass-input py-2 font-bold text-center tracking-wider text-sm"
                                    />
                                </div>
                            )}
                        </div>
                    )}
                </div>

                {/* 3. PATTERNS & COLORS */}
                <div className="space-y-3">
                    <AccordionHeader title="QR Pattern & Custom Colors" id="pattern" activeIcon={<Sparkles className="w-4 h-4 text-indigo-400" />} />
                    {openSection === 'pattern' && (
                        <div className="p-5 bg-black/20 border border-t-0 border-white/10 rounded-b-xl -mt-4 pt-6 space-y-6 animate-in fade-in slide-in-from-top-2">
                            
                            {/* Body Pattern Grid */}
                            <div>
                                <label className="block text-xs font-semibold text-slate-400 mb-3 uppercase tracking-wider">Body Pattern Style</label>
                                <div className="grid grid-cols-5 gap-2.5">
                                    {[
                                        { id: 'square', label: 'Squares', element: <div className="grid grid-cols-3 gap-0.5 w-6 h-6"><div className="bg-current"></div><div className="bg-current"></div><div className="bg-current"></div><div className="bg-current"></div><div className="bg-current"></div><div className="bg-current"></div><div className="bg-current"></div><div className="bg-current"></div><div className="bg-current"></div></div> },
                                        { id: 'dots', label: 'Dots', element: <div className="grid grid-cols-3 gap-0.5 w-6 h-6"><div className="bg-current rounded-full"></div><div className="bg-current rounded-full"></div><div className="bg-current rounded-full"></div><div className="bg-current rounded-full"></div><div className="bg-current rounded-full"></div><div className="bg-current rounded-full"></div><div className="bg-current rounded-full"></div><div className="bg-current rounded-full"></div><div className="bg-current rounded-full"></div></div> },
                                        { id: 'extra-rounded', label: 'Diamonds', element: <div className="grid grid-cols-3 gap-0.5 w-6 h-6 rotate-45 scale-75"><div className="bg-current"></div><div className="bg-current"></div><div className="bg-current"></div><div className="bg-current"></div><div className="bg-current"></div><div className="bg-current"></div><div className="bg-current"></div><div className="bg-current"></div><div className="bg-current"></div></div> },
                                        { id: 'classy', label: 'Crosses', element: <div className="flex items-center justify-center font-bold text-lg leading-none">+</div> },
                                        { id: 'rounded', label: 'Blocks', element: <div className="grid grid-cols-3 gap-0.5 w-6 h-6"><div className="bg-current rounded-[2px]"></div><div className="bg-current rounded-[2px]"></div><div className="bg-current rounded-[2px]"></div><div className="bg-current rounded-[2px]"></div><div className="bg-current rounded-[2px]"></div><div className="bg-current rounded-[2px]"></div><div className="bg-current rounded-[2px]"></div><div className="bg-current rounded-[2px]"></div><div className="bg-current rounded-[2px]"></div></div> },
                                    ].map(pat => (
                                        <button
                                            key={pat.id}
                                            type="button"
                                            onClick={() => setDotType(pat.id as DotType)}
                                            className={`aspect-square rounded-xl flex flex-col items-center justify-center p-1 border transition-all ${dotType === pat.id ? 'bg-indigo-500/20 border-indigo-500 text-indigo-400 shadow-md scale-95' : 'bg-white/5 border-white/10 hover:bg-white/10 text-slate-300'}`}
                                        >
                                            {pat.element}
                                            <span className="text-[9px] font-medium mt-1">{pat.label}</span>
                                        </button>
                                    ))}
                                </div>
                            </div>

                            {/* Foreground Color Settings */}
                            <div className="bg-white/5 p-4 rounded-xl space-y-4">
                                <div className="flex items-center justify-between">
                                    <span className="text-xs font-semibold text-slate-300 uppercase tracking-wide">Linear Gradient Pattern</span>
                                    <label className="relative inline-flex items-center cursor-pointer">
                                        <input type="checkbox" className="sr-only peer" checked={useGradient} onChange={(e) => setUseGradient(e.target.checked)} />
                                        <div className="w-9 h-5 bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-indigo-500"></div>
                                    </label>
                                </div>

                                <div className="flex gap-4">
                                    <div className="flex-1">
                                        <label className="text-[10px] text-slate-400 mb-1.5 block">{useGradient ? 'Start Color' : 'QR Color'}</label>
                                        <div className="flex items-center gap-2 bg-black/40 border border-white/10 rounded-lg p-1.5">
                                            <input type="color" value={fgColor} onChange={(e) => setFgColor(e.target.value)} className="w-8 h-8 rounded bg-transparent border-0 cursor-pointer" />
                                            <span className="text-xs font-mono text-slate-300 uppercase">{fgColor}</span>
                                        </div>
                                    </div>

                                    {useGradient && (
                                        <div className="flex-1 animate-in fade-in">
                                            <label className="text-[10px] text-slate-400 mb-1.5 block">End Color</label>
                                            <div className="flex items-center gap-2 bg-black/40 border border-white/10 rounded-lg p-1.5">
                                                <input type="color" value={fgColor2} onChange={(e) => setFgColor2(e.target.value)} className="w-8 h-8 rounded bg-transparent border-0 cursor-pointer" />
                                                <span className="text-xs font-mono text-slate-300 uppercase">{fgColor2}</span>
                                            </div>
                                        </div>
                                    )}
                                </div>

                                {useGradient && (
                                    <div className="pt-2 animate-in fade-in">
                                        <div className="flex justify-between text-[10px] text-slate-400 mb-1 font-bold">
                                            <span>GRADIENT ROTATION ANGLE</span>
                                            <span className="text-indigo-400">{gradientAngle}°</span>
                                        </div>
                                        <input 
                                            type="range" 
                                            min="0" 
                                            max="360" 
                                            value={gradientAngle}
                                            onChange={(e) => setGradientAngle(Number(e.target.value))}
                                            className="w-full h-1 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-indigo-500"
                                        />
                                    </div>
                                )}
                            </div>

                            {/* Background Color Settings */}
                            <div>
                                <label className="text-xs font-semibold text-slate-400 mb-1.5 block uppercase tracking-wider">Background Color</label>
                                <div className="flex items-center gap-2 bg-black/40 border border-white/10 rounded-lg p-1.5 w-full sm:w-1/2">
                                    <input type="color" value={bgColor} onChange={(e) => setBgColor(e.target.value)} className="w-8 h-8 rounded bg-transparent border-0 cursor-pointer" />
                                    <span className="text-xs font-mono text-slate-300 uppercase">{bgColor}</span>
                                </div>
                            </div>

                            {/* Isolated Eye Color Suite */}
                            <div className="bg-white/5 p-4 rounded-xl space-y-4">
                                <div className="flex items-center justify-between">
                                    <span className="text-xs font-semibold text-slate-300 uppercase tracking-wide">Isolated Custom Eye Colors</span>
                                    <label className="relative inline-flex items-center cursor-pointer">
                                        <input type="checkbox" className="sr-only peer" checked={customEyeColors} onChange={(e) => setCustomEyeColors(e.target.checked)} />
                                        <div className="w-9 h-5 bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-indigo-500"></div>
                                    </label>
                                </div>

                                {customEyeColors && (
                                    <div className="grid grid-cols-2 gap-4 animate-in fade-in">
                                        <div>
                                            <label className="text-[10px] text-slate-400 mb-1.5 block">Eye Frame (Outer Square)</label>
                                            <div className="flex items-center gap-2 bg-black/40 border border-white/10 rounded-lg p-1.5">
                                                <input type="color" value={eyeFrameColor} onChange={(e) => setEyeFrameColor(e.target.value)} className="w-8 h-8 rounded bg-transparent border-0 cursor-pointer" />
                                                <span className="text-xs font-mono text-slate-300 uppercase">{eyeFrameColor}</span>
                                            </div>
                                        </div>
                                        <div>
                                            <label className="text-[10px] text-slate-400 mb-1.5 block">Eye Ball (Inner Dot)</label>
                                            <div className="flex items-center gap-2 bg-black/40 border border-white/10 rounded-lg p-1.5">
                                                <input type="color" value={eyeBallColor} onChange={(e) => setEyeBallColor(e.target.value)} className="w-8 h-8 rounded bg-transparent border-0 cursor-pointer" />
                                                <span className="text-xs font-mono text-slate-300 uppercase">{eyeBallColor}</span>
                                            </div>
                                        </div>
                                    </div>
                                )}
                            </div>

                        </div>
                    )}
                </div>

                {/* 4. CORNERS STYLE SELECTOR */}
                <div className="space-y-3">
                    <AccordionHeader title="Eye Shapes" id="corners" activeIcon={<CheckCircle2 className="w-4 h-4 text-purple-400" />} />
                    {openSection === 'corners' && (
                        <div className="p-5 bg-black/20 border border-t-0 border-white/10 rounded-b-xl -mt-4 pt-6 space-y-6 animate-in fade-in slide-in-from-top-2">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">

                                <div>
                                    <p className="text-xs font-semibold text-slate-400 mb-3 uppercase tracking-wider">Eye Frame (Outer)</p>
                                    <div className="flex gap-3">
                                        {[
                                            { id: 'square', element: <div className="w-5 h-5 border-2 border-current rounded-[0px]"></div> },
                                            { id: 'extra-rounded', element: <div className="w-5 h-5 border-2 border-current rounded-md"></div> },
                                            { id: 'dot', element: <div className="w-5 h-5 border-2 border-current rounded-full"></div> },
                                        ].map(p => (
                                            <button
                                                key={p.id}
                                                type="button"
                                                onClick={() => setCornerSquareType(p.id as CornerSquareType)}
                                                className={`w-12 h-12 rounded-xl flex items-center justify-center border transition-all ${cornerSquareType === p.id ? 'bg-purple-500/20 border-purple-500 text-purple-400 shadow-md scale-95' : 'bg-white/5 border-white/10 hover:bg-white/10 text-slate-300'}`}
                                            >
                                                {p.element}
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                <div>
                                    <p className="text-xs font-semibold text-slate-400 mb-3 uppercase tracking-wider">Eye Ball (Inner)</p>
                                    <div className="flex gap-3">
                                        {[
                                            { id: 'square', element: <div className="w-3.5 h-3.5 bg-current rounded-[0px]"></div> },
                                            { id: 'dot', element: <div className="w-3.5 h-3.5 bg-current rounded-full"></div> },
                                        ].map(p => (
                                            <button
                                                key={p.id}
                                                type="button"
                                                onClick={() => setCornerDotType(p.id as CornerDotType)}
                                                className={`w-12 h-12 rounded-xl flex items-center justify-center border transition-all ${cornerDotType === p.id ? 'bg-purple-500/20 border-purple-500 text-purple-400 shadow-md scale-95' : 'bg-white/5 border-white/10 hover:bg-white/10 text-slate-300'}`}
                                            >
                                                {p.element}
                                            </button>
                                        ))}
                                    </div>
                                </div>

                            </div>
                        </div>
                    )}
                </div>

                {/* 5. LOGO INTEGRATION */}
                <div className="space-y-3">
                    <AccordionHeader title="Logo Upload" id="logo" activeIcon={<Upload className="w-4 h-4 text-amber-400" />} />
                    {openSection === 'logo' && (
                        <div className="p-5 bg-black/20 border border-t-0 border-white/10 rounded-b-xl -mt-4 pt-6 space-y-4 animate-in fade-in slide-in-from-top-2">
                            <p className="text-xs text-slate-400">Embed your brand logo in the center of the QR code matrix.</p>
                            
                            {!logoBase64 ? (
                                <label className="flex flex-col items-center justify-center p-6 border-2 border-dashed border-white/20 rounded-xl hover:border-amber-400 hover:bg-amber-400/5 transition-all cursor-pointer">
                                    <Upload className="w-6 h-6 text-slate-400 mb-2" />
                                    <span className="text-xs font-bold text-slate-200">Select Image</span>
                                    <span className="text-[9px] text-slate-500 mt-1">PNG, JPG, or SVG up to 2MB</span>
                                    <input type="file" accept="image/*" onChange={handleLogoUpload} className="hidden" />
                                </label>
                            ) : (
                                <div className="space-y-4">
                                    <div className="flex items-center justify-between p-3 bg-black/30 border border-white/10 rounded-xl">
                                        <div className="flex items-center gap-3">
                                            <img src={logoBase64} alt="Logo Preview" className="w-10 h-10 rounded bg-white object-contain border border-white/10" />
                                            <span className="text-xs text-amber-400 font-bold border border-amber-500/30 bg-amber-500/10 px-3 py-1 rounded-full flex items-center gap-1.5"><Check className="w-3.5 h-3.5" /> Embedded</span>
                                        </div>
                                        <button onClick={() => setLogoBase64(null)} className="p-2.5 text-red-400 hover:bg-red-400/20 rounded-xl transition-colors shrink-0">
                                            <Trash2 className="w-4.5 h-4.5" />
                                        </button>
                                    </div>

                                    {/* Logo Controls */}
                                    <div className="space-y-4 bg-white/5 p-4 rounded-xl">
                                        <div>
                                            <div className="flex justify-between text-[10px] text-slate-400 mb-1 font-bold">
                                                <span>LOGO DISPLAY SCALE</span>
                                                <span className="text-amber-400">{Math.round(logoScale * 100)}%</span>
                                            </div>
                                            <input 
                                                type="range" 
                                                min="0.05" 
                                                max="0.20" 
                                                step="0.01"
                                                value={logoScale}
                                                onChange={(e) => setLogoScale(Number(e.target.value))}
                                                className="w-full h-1 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-amber-500"
                                            />
                                            <p className="text-[9px] text-slate-500 mt-1 font-medium">Safe cap at 20% to prevent blocking QR scanner readability.</p>
                                        </div>

                                        <div className="flex items-center justify-between border-t border-white/5 pt-3">
                                            <span className="text-xs font-semibold text-slate-300">CLEAR QR MATRIX BEHIND LOGO</span>
                                            <label className="relative inline-flex items-center cursor-pointer">
                                                <input type="checkbox" className="sr-only peer" checked={hideLogoBackground} onChange={(e) => setHideLogoBackground(e.target.checked)} />
                                                <div className="w-9 h-5 bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-amber-500"></div>
                                            </label>
                                        </div>
                                    </div>
                                </div>
                            )}
                        </div>
                    )}
                </div>

                {/* 6. PASSWORD LOCK SUITE (Only relevant for URLs) */}
                {(!isDynamic && contentType === 'url') && (
                    <div className="p-4 bg-black/40 border border-white/5 rounded-2xl flex flex-col md:flex-row gap-4 items-center animate-in fade-in">
                        <div className="flex-1 w-full">
                            <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-300 mb-1.5 uppercase tracking-wider">
                                <Lock className="w-3.5 h-3.5 text-blue-400" /> Secure Link Lock (Optional)
                            </label>
                            <input
                                type="password"
                                placeholder="Unlock with password on destination redirect"
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                className="glass-input py-2 text-xs"
                            />
                        </div>
                        <div className="shrink-0 w-full md:w-auto self-end">
                            <button
                                onClick={handleLockData}
                                disabled={isLocking || !password || lockedUrl !== null}
                                className="w-full glass-button py-2 px-5 bg-blue-600/20 text-blue-300 border-blue-500/30 disabled:opacity-40 text-xs font-bold"
                            >
                                {lockedUrl ? <Check className="w-3.5 h-3.5 mx-auto" /> : isLocking ? 'Securing...' : 'Lock QR Destination'}
                            </button>
                        </div>
                    </div>
                )}
                {lockError && <p className="text-red-400 text-xs mt-1 animate-in fade-in">{lockError}</p>}
                {lockedUrl && (
                    <div className="p-3 bg-green-500/10 border border-green-500/20 text-green-400 text-[11px] rounded-lg animate-in fade-in">
                        🔐 **Locked Destination URL**: `{lockedUrl}`
                    </div>
                )}

            </div>

            {/* STICKY RIGHT PREVIEW PANEL */}
            <div className="lg:w-[410px] shrink-0 lg:sticky lg:top-8 flex flex-col items-center space-y-5 self-start z-10 w-full mb-10">

                <div className="flex items-center gap-1.5 font-bold text-xs bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 px-5 py-2 rounded-full">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse"></span>
                    INTERACTIVE RENDER PREVIEW
                </div>

                <div className="p-5 rounded-3xl flex flex-col items-center justify-center w-full relative bg-slate-900/40 border border-white/5 shadow-2xl backdrop-blur-3xl min-h-[380px]">

                    {/* Export Wrapper - Kept stable in DOM with dynamic CSS injected */}
                    <div
                        ref={frameRef}
                        className="relative flex flex-col items-center justify-center transition-all bg-transparent w-full px-2 py-4"
                    >
                        {/* THE ACTUAL MAGIC CONDITIONAL WRAPPER STYLED VIA INLINE CSS */}
                        <div
                            className="relative flex flex-col items-center justify-center shadow-xl transition-all duration-300"
                            style={getFrameWrapperStyle()}
                        >

                            {/* iPhone Notch */}
                            {frameType === 'phone' && (
                                <div className="w-20 h-5 bg-slate-800 rounded-b-xl absolute top-0 left-1/2 -translate-x-1/2 z-10 flex justify-center items-center">
                                    <div className="w-10 h-1 bg-slate-900 rounded-full"></div>
                                </div>
                            )}

                            {/* Clipboard Top */}
                            {frameType === 'clipboard' && (
                                <div className="w-20 h-5 bg-slate-400 rounded-t-md absolute -top-4 left-1/2 -translate-x-1/2 z-10 border border-slate-500"></div>
                            )}

                            {/* Monitor Stand */}
                            {frameType === 'monitor' && (
                                <div className="w-16 h-6 bg-slate-400 absolute -bottom-[26px] left-1/2 -translate-x-1/2 z-0 border-x border-slate-500 flex items-end justify-center">
                                    <div className="w-24 h-1.5 bg-slate-600 rounded-t-full absolute -bottom-[1px]"></div>
                                </div>
                            )}

                            {/* Top Text Overlays */}
                            {frameType.startsWith('top-') && (
                                <div className="absolute top-0.5 w-full flex items-center justify-center text-black font-extrabold text-[11px] tracking-widest z-10 uppercase">
                                    {frameText}
                                </div>
                            )}

                            {frameType === 'ticket' && (
                                <div className="w-full flex items-center justify-center text-slate-800 font-extrabold text-[11px] tracking-widest mb-3 uppercase border-b border-dashed border-slate-400 pb-2">
                                    {frameText}
                                </div>
                            )}

                            {/* ------------------------------------- */}
                            {/* STABLE QR CANVAS REF CONTAINER ALWAYS LIVES HERE! */}
                            <div className="bg-transparent rounded-lg relative z-20 flex items-center justify-center pointer-events-none p-1.5 w-[215px] h-[215px]">
                                <div ref={qrRef} className="rounded overflow-hidden relative z-20" style={{ backgroundColor: bgColor }} />
                            </div>
                            {/* ------------------------------------- */}

                            {/* Bottom Text Overlays */}
                            {frameType.startsWith('bottom-') && (
                                <div className="absolute bottom-0.5 w-full flex flex-col justify-end text-black font-extrabold text-[11px] tracking-widest z-10 items-center h-8 pb-[4px] uppercase">
                                    {frameText}
                                </div>
                            )}

                            {frameType === 'polaroid' && (
                                <div className="w-full text-center text-slate-800 font-medium text-lg mt-3 z-10 tracking-wide">
                                    {frameText}
                                </div>
                            )}

                            {frameType === 'badge' && (
                                <div className="w-[140px] text-center text-slate-800 font-black tracking-tighter text-[10px] mt-2.5 uppercase z-10 bg-white/90 py-0.5 rounded shadow-sm">
                                    {frameText}
                                </div>
                            )}

                            {frameType === 'phone' && (
                                <>
                                    <div className="w-full text-center text-white font-semibold text-xs mt-4 opacity-90 z-10 tracking-wider uppercase">{frameText}</div>
                                    <div className="w-12 h-1 bg-white/20 rounded-full absolute bottom-1.5 left-1/2 -translate-x-1/2 z-10"></div>
                                </>
                            )}

                            {getTooltipArrow()}
                        </div>
                    </div>

                </div>

                {/* Contrast warning element */}
                {isUnreadable && (
                    <div className="w-full p-3.5 bg-amber-500/10 border border-amber-500/30 text-amber-400 text-xs rounded-2xl flex items-start gap-2 animate-in slide-in-from-bottom-2">
                        <AlertTriangle className="w-5 h-5 shrink-0 text-amber-500" />
                        <div>
                            <span className="font-bold block">⚠️ Low Readability Contrast</span>
                            <span className="text-[11px] leading-relaxed text-slate-300">
                                The current contrast ratio ({minContrast.toFixed(2)}:1) is below recommended levels. QR scanners may fail to scan it. Please increase foreground depth or lighten background colors.
                            </span>
                        </div>
                    </div>
                )}

                {/* STANDALONE / VECTOR EXPORT MATRIX TRAY */}
                <div className="w-full bg-black/40 border border-white/5 rounded-2xl p-4 space-y-3">
                    <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider">Export Standalone Art Assets</h3>
                    <div className="grid grid-cols-2 gap-2">
                        <button 
                            onClick={() => downloadStandalone('png')} 
                            className="p-2.5 bg-white/5 hover:bg-white/10 border border-white/10 text-white rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-all"
                        >
                            <Download className="w-4 h-4 text-emerald-400" /> standalone PNG (2000px)
                        </button>
                        <button 
                            onClick={() => downloadStandalone('svg')} 
                            className="p-2.5 bg-white/5 hover:bg-white/10 border border-white/10 text-white rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-all"
                        >
                            <Download className="w-4 h-4 text-purple-400" /> scalable Vector (SVG)
                        </button>
                    </div>

                    <div className="h-px bg-white/5 my-1" />

                    <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider">Download Mockup Frame</h3>
                    <div className="grid grid-cols-2 gap-2">
                        <button 
                            onClick={() => downloadMockup('png')} 
                            className="p-2.5 bg-blue-600/10 hover:bg-blue-600/20 border border-blue-500/20 text-blue-300 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-all"
                        >
                            <Download className="w-4 h-4" /> Mockup PNG
                        </button>
                        <button 
                            onClick={() => downloadMockup('jpeg')} 
                            className="p-2.5 bg-indigo-600/10 hover:bg-indigo-600/20 border border-indigo-500/20 text-indigo-300 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-all"
                        >
                            <Download className="w-4 h-4" /> Mockup JPEG
                        </button>
                    </div>
                </div>

                {/* DYNAMIC MARKETING MOCK ANALYTICS PANEL */}
                {isDynamic && (
                    <div className="w-full bg-black/40 border border-purple-500/20 rounded-2xl p-4 space-y-4 animate-in fade-in duration-300">
                        <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-purple-300 uppercase tracking-wider flex items-center gap-1.5">
                                <BarChart2 className="w-4 h-4" /> Marketing Campaigns Insight
                            </span>
                            <span className="text-[10px] text-green-400 border border-green-500/20 bg-green-500/10 px-2 py-0.5 rounded-full font-bold uppercase tracking-wide">Live</span>
                        </div>

                        {/* Top KPI row */}
                        <div className="grid grid-cols-2 gap-2">
                            <div className="bg-white/5 border border-white/5 rounded-xl p-3">
                                <span className="block text-[10px] text-slate-400 uppercase font-semibold">Total Scan Counts</span>
                                <div className="flex items-baseline gap-1.5 mt-1">
                                    <span className="text-lg font-extrabold text-white">1,482</span>
                                    <span className="text-[10px] text-emerald-400 font-bold">+18.2%</span>
                                </div>
                            </div>
                            <div className="bg-white/5 border border-white/5 rounded-xl p-3">
                                <span className="block text-[10px] text-slate-400 uppercase font-semibold">Target Redirect URL</span>
                                <div className="text-xs font-bold text-purple-400 truncate mt-1.5" title={simulatedDestination}>
                                    {simulatedDestination.replace(/^https?:\/\//i, '') || 'None'}
                                </div>
                            </div>
                        </div>

                        {/* Device Progress Bars */}
                        <div className="space-y-2.5">
                            <span className="block text-[10px] text-slate-400 font-bold uppercase tracking-wider">Top Scanning Devices</span>
                            <div className="space-y-1.5">
                                <div>
                                    <div className="flex justify-between text-[11px] text-slate-300 mb-0.5">
                                        <span className="flex items-center gap-1 font-medium"><Smartphone className="w-3.5 h-3.5 text-purple-400" /> Mobile (iOS & Android)</span>
                                        <span className="font-bold">84%</span>
                                    </div>
                                    <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
                                        <div className="h-full bg-gradient-to-r from-purple-500 to-indigo-500" style={{ width: '84%' }}></div>
                                    </div>
                                </div>
                                <div>
                                    <div className="flex justify-between text-[11px] text-slate-300 mb-0.5">
                                        <span className="flex items-center gap-1 font-medium"><Monitor className="w-3.5 h-3.5 text-slate-400" /> Desktop Workstations</span>
                                        <span className="font-bold">12%</span>
                                    </div>
                                    <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
                                        <div className="h-full bg-slate-500" style={{ width: '12%' }}></div>
                                    </div>
                                </div>
                                <div>
                                    <div className="flex justify-between text-[11px] text-slate-300 mb-0.5">
                                        <span className="flex items-center gap-1 font-medium"><Smartphone className="w-3.5 h-3.5 text-slate-500" /> Tablets & Tablets</span>
                                        <span className="font-bold">4%</span>
                                    </div>
                                    <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
                                        <div className="h-full bg-slate-600" style={{ width: '4%' }}></div>
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Peak times SVG curved graph */}
                        <div className="space-y-2">
                            <span className="block text-[10px] text-slate-400 font-bold uppercase tracking-wider">Peak Scan Times (Last 7 Days)</span>
                            <div className="w-full h-24 bg-white/5 border border-white/5 rounded-xl p-2.5 flex items-center justify-center">
                                <svg viewBox="0 0 280 80" className="w-full h-full text-purple-500 overflow-visible">
                                    <defs>
                                        <linearGradient id="glowGrad" x1="0" y1="0" x2="0" y2="1">
                                            <stop offset="0%" stopColor="#a855f7" stopOpacity="0.4" />
                                            <stop offset="100%" stopColor="#a855f7" stopOpacity="0.0" />
                                        </linearGradient>
                                    </defs>
                                    {/* Grids */}
                                    <line x1="0" y1="20" x2="280" y2="20" stroke="white" strokeOpacity="0.05" strokeDasharray="3 3" />
                                    <line x1="0" y1="50" x2="280" y2="50" stroke="white" strokeOpacity="0.05" strokeDasharray="3 3" />
                                    {/* Gradient Fill under Path */}
                                    <path 
                                        d="M 0 80 Q 20 60 40 70 T 80 20 T 120 40 T 160 15 T 200 65 T 240 30 T 280 60 L 280 80 Z" 
                                        fill="url(#glowGrad)" 
                                    />
                                    {/* Curve path */}
                                    <path 
                                        d="M 0 80 Q 20 60 40 70 T 80 20 T 120 40 T 160 15 T 200 65 T 240 30 T 280 60" 
                                        fill="none" 
                                        stroke="#a855f7" 
                                        strokeWidth="2.5" 
                                        strokeLinecap="round"
                                    />
                                    {/* Data dots */}
                                    <circle cx="80" cy="20" r="4.5" fill="#c084fc" stroke="#000" strokeWidth="1.5" className="animate-pulse" />
                                    <circle cx="160" cy="15" r="4.5" fill="#c084fc" stroke="#000" strokeWidth="1.5" className="animate-pulse" />
                                    {/* Tooltip labels */}
                                    <text x="80" y="12" fill="#c084fc" fontSize="9" fontWeight="bold" textAnchor="middle">Peak</text>
                                    <text x="160" y="7" fill="#c084fc" fontSize="9" fontWeight="bold" textAnchor="middle">Weekend</text>
                                    {/* Days labels */}
                                    <text x="5" y="76" fill="#64748b" fontSize="8">Mon</text>
                                    <text x="93" y="76" fill="#64748b" fontSize="8">Wed</text>
                                    <text x="186" y="76" fill="#64748b" fontSize="8">Fri</text>
                                    <text x="260" y="76" fill="#64748b" fontSize="8">Sun</text>
                                </svg>
                            </div>
                        </div>
                    </div>
                )}

            </div>

        </div>
    );
}
