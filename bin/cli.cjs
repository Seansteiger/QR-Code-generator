#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
const readline = require('readline');

const VERSION = '0.1.0';

function getConfig() {
  const baseUrl = (process.env.GENQR_BASE_URL || 'https://genqr.steigeronline.co.za').replace(/\/+$/, '');
  const apiKey = (process.env.GENQR_API_KEY || '').trim();
  return { baseUrl, apiKey };
}

function buildHeaders(extra = {}) {
  const { apiKey } = getConfig();
  const headers = { ...extra };
  if (apiKey) headers['x-api-key'] = apiKey;
  return headers;
}

async function apiFetch(endpoint, options = {}) {
  const { baseUrl } = getConfig();
  const url = `${baseUrl}${endpoint.startsWith('/') ? endpoint : `/${endpoint}`}`;
  const headers = buildHeaders(options.headers || {});
  if (options.body && !headers['content-type'] && !headers['Content-Type']) {
    headers['content-type'] = 'application/json';
  }
  let res;
  try {
    res = await fetch(url, { ...options, headers });
  } catch (err) {
    throw new Error(`Network error reaching ${url}: ${err.message}`);
  }
  return res;
}

async function readJsonResponse(res) {
  const text = await res.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { raw: text };
    }
  }
  if (!res.ok) {
    const msg = (data && (data.error || data.message)) || `HTTP ${res.status} ${res.statusText}`;
    const err = new Error(msg);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

function parseArgs(argv) {
  const positionals = [];
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--') {
      positionals.push(...argv.slice(i + 1));
      break;
    }
    if (arg.startsWith('--')) {
      const eq = arg.indexOf('=');
      if (eq !== -1) {
        flags[arg.slice(2, eq)] = arg.slice(eq + 1);
      } else {
        const key = arg.slice(2);
        const next = argv[i + 1];
        if (next !== undefined && !next.startsWith('-')) {
          flags[key] = next;
          i++;
        } else {
          flags[key] = true;
        }
      }
    } else if (arg.startsWith('-') && arg.length > 1) {
      const short = arg.slice(1);
      if (short === 'h') flags.help = true;
      else if (short === 'v') flags.version = true;
      else flags[short] = true;
    } else {
      positionals.push(arg);
    }
  }
  return { positionals, flags };
}

function parseTags(val) {
  if (!val || typeof val !== 'string') return undefined;
  const list = val.split(',').map((s) => s.trim()).filter(Boolean);
  return list.length > 0 ? list : undefined;
}

function printJson(obj) {
  process.stdout.write(JSON.stringify(obj, null, 2) + '\n');
}

function formatDate(iso) {
  if (!iso) return '-';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? String(iso) : d.toISOString().replace('T', ' ').slice(0, 19) + 'Z';
}

function printUsage() {
  const help = `GenQR CLI v${VERSION} — QR codes, short links & scan analytics

Usage:
  genqr <command> [options]

Environment:
  GENQR_BASE_URL   API base URL (default: https://genqr.steigeronline.co.za)
  GENQR_API_KEY    Optional API key sent as x-api-key header

Commands:
  doctor
      Check connectivity to GENQR_BASE_URL, /api/health, storage mode, and link count.

  link create --url <url> [--slug <alias>] [--label <name>] [--tags a,b] [--password <pw>] [--expires-at <iso>] [--json]
      Create a tracked short link.

  link list [--used | --unused] [--search <q>] [--tag <tag>] [--status active|paused] [--json]
      List tracked links and their scan counts.

  link stats <slug> [--json]
      Show full tracking analytics (USED/UNUSED status, scans, devices, countries, referrers).

  link update <slug> [--url <newUrl>] [--pause | --resume] [--label <name>] [--tags a,b] [--expires-at <iso>] [--json]
      Update destination URL, active status, label, tags, or expiration.

  link delete <slug> [--json]
      Delete a tracked link.

  qr create --url <url> [--track] [--slug <alias>] [--label <name>] [--tags a,b] [--password <pw>]
            [--format png|svg] [--size 1024] [--fg #18181b] [--bg #ffffff] [--ec H] [--margin 2] [--out ./qr.png] [--json]
      Generate a QR code (writes binary PNG/SVG when --out is given, or returns JSON/dataurl).

  repl
      Launch interactive REPL mode (also runs when invoked with no arguments).

Global flags:
  --json           Output machine-readable JSON
  -h, --help       Show this help message
  -v, --version    Show CLI version
`;
  process.stdout.write(help);
}

async function cmdDoctor(flags) {
  const { baseUrl, apiKey } = getConfig();
  const started = Date.now();
  const healthRes = await apiFetch('/api/health');
  const health = await readJsonResponse(healthRes);
  const latencyMs = Date.now() - started;

  let totalLinks = health.totalLinks ?? health.linksCount ?? health.linkCount ?? null;
  if (totalLinks === null) {
    try {
      const linksRes = await apiFetch('/api/links');
      const linksData = await readJsonResponse(linksRes);
      const list = Array.isArray(linksData) ? linksData : (linksData.links || linksData.items || []);
      totalLinks = list.length;
    } catch {
      totalLinks = null;
    }
  }

  const storageMode = health.storageMode || health.storage || health.mode || 'unknown';
  const payload = {
    ok: true,
    baseUrl,
    apiKeyConfigured: Boolean(apiKey),
    latencyMs,
    storageMode,
    totalLinks,
    health,
  };

  if (flags.json) return printJson(payload);

  console.log(`GenQR Doctor`);
  console.log(`  Base URL:      ${baseUrl}`);
  console.log(`  API Key:       ${apiKey ? 'configured' : 'not set'}`);
  console.log(`  Health:        OK (${latencyMs}ms)`);
  console.log(`  Storage Mode:  ${storageMode}`);
  console.log(`  Tracked Links: ${totalLinks !== null ? totalLinks : 'unknown'}`);
}

async function cmdLinkCreate(flags) {
  const url = flags.url;
  if (!url || typeof url !== 'string') {
    throw new Error('Missing required option: --url <url>');
  }
  const body = {
    url,
    source: 'cli',
    ...(flags.slug && { customSlug: String(flags.slug) }),
    ...(flags.label && { label: String(flags.label) }),
    ...(flags.tags && { tags: parseTags(flags.tags) }),
    ...(flags.password && { password: String(flags.password) }),
    ...(flags['expires-at'] && { expiresAt: String(flags['expires-at']) }),
  };

  const res = await apiFetch('/api/shorten', {
    method: 'POST',
    body: JSON.stringify(body),
  });
  const data = await readJsonResponse(res);
  if (flags.json) return printJson(data);

  const entry = data.entry || data.link || data;
  const { baseUrl } = getConfig();
  const slug = entry.slug || data.slug;
  const shortUrl = data.shortUrl || entry.shortUrl || (slug ? `${baseUrl}/${slug}` : '-');
  console.log(`Created short link:`);
  console.log(`  Slug:       ${slug}`);
  console.log(`  Short URL:  ${shortUrl}`);
  console.log(`  Target URL: ${entry.originalUrl || url}`);
  if (entry.label) console.log(`  Label:      ${entry.label}`);
  if (Array.isArray(entry.tags) && entry.tags.length) console.log(`  Tags:       ${entry.tags.join(', ')}`);
}

async function cmdLinkList(flags) {
  const params = new URLSearchParams();
  if (flags.search) params.set('q', String(flags.search));
  if (flags.q) params.set('q', String(flags.q));
  if (flags.tag) params.set('tag', String(flags.tag));
  if (flags.used) params.set('used', 'true');
  else if (flags.unused) params.set('used', 'false');
  if (flags.status) params.set('status', String(flags.status));

  const qs = params.toString();
  const res = await apiFetch(`/api/links${qs ? `?${qs}` : ''}`);
  const data = await readJsonResponse(res);
  if (flags.json) return printJson(data);

  const links = Array.isArray(data) ? data : (data.links || data.items || []);
  if (links.length === 0) {
    console.log('No links found.');
    return;
  }

  for (const item of links) {
    const clicks = item.clicks ?? item.totalScans ?? 0;
    const unique = item.uniqueClicks ?? item.uniqueScans ?? clicks;
    const used = item.hasBeenUsed !== undefined ? item.hasBeenUsed : clicks > 0;
    const active = item.isActive !== undefined ? item.isActive : item.status !== 'paused';
    const statusTag = active ? 'ACTIVE' : 'PAUSED';
    const usedTag = used ? 'USED' : 'UNUSED';
    const labelPart = item.label ? ` [${item.label}]` : '';
    console.log(`${item.slug}${labelPart} | ${statusTag} | ${usedTag} | scans: ${clicks} (unique: ${unique}) | ${item.originalUrl}`);
  }
}

function formatBreakdown(title, items) {
  if (!items) return;
  const entries = Array.isArray(items)
    ? items.map((x) => [x.name || x.label || x.key || x.value || 'unknown', x.count ?? x.scans ?? 0])
    : Object.entries(items);
  if (entries.length === 0) return;
  console.log(`  ${title}:`);
  for (const [k, v] of entries.slice(0, 8)) {
    console.log(`    - ${k}: ${v}`);
  }
}

async function cmdLinkStats(positionals, flags) {
  const slug = positionals[0] || flags.slug;
  if (!slug || typeof slug !== 'string') {
    throw new Error('Missing required <slug> argument.');
  }
  const res = await apiFetch(`/api/links/${encodeURIComponent(slug)}`);
  const data = await readJsonResponse(res);
  if (flags.json) return printJson(data);

  const link = data.link || data.entry || data;
  const stats = data.stats || data;
  const clicks = link.clicks ?? stats.totalScans ?? stats.clicks ?? 0;
  const unique = link.uniqueClicks ?? stats.uniqueScans ?? stats.uniqueClicks ?? 0;
  const used = link.hasBeenUsed ?? stats.hasBeenUsed ?? clicks > 0;
  const active = link.isActive !== undefined ? link.isActive : link.status !== 'paused';

  console.log(`Link Stats: ${link.slug || slug}`);
  console.log(`  Status:        ${used ? 'USED' : 'UNUSED'} (${active ? 'ACTIVE' : 'PAUSED'})`);
  console.log(`  Target URL:    ${link.originalUrl || '-'}`);
  if (link.shortUrl || data.shortUrl) console.log(`  Short URL:     ${link.shortUrl || data.shortUrl}`);
  if (link.label) console.log(`  Label:         ${link.label}`);
  console.log(`  Total Scans:   ${clicks}`);
  console.log(`  Unique Scans:  ${unique}`);
  console.log(`  First Scan:    ${formatDate(stats.firstScannedAt || link.firstScannedAt)}`);
  console.log(`  Last Scan:     ${formatDate(stats.lastScannedAt || link.lastScannedAt)}`);

  formatBreakdown('Top Devices', stats.devices || stats.topDevices);
  formatBreakdown('Top Countries', stats.countries || stats.topCountries);
  formatBreakdown('Top Referrers', stats.referrers || stats.topReferrers);

  const recent = stats.recentScans || data.recentScans || data.events || [];
  if (Array.isArray(recent) && recent.length > 0) {
    console.log(`  Recent Scans (${Math.min(recent.length, 10)}):`);
    for (const ev of recent.slice(0, 10)) {
      const when = formatDate(ev.timestamp || ev.createdAt || ev.scannedAt);
      const parts = [ev.device, ev.os, ev.browser, ev.country, ev.referrer].filter(Boolean);
      console.log(`    - ${when}${parts.length ? ` | ${parts.join(' / ')}` : ''}`);
    }
  }
}

async function cmdLinkUpdate(positionals, flags) {
  const slug = positionals[0] || flags.slug;
  if (!slug || typeof slug !== 'string') {
    throw new Error('Missing required <slug> argument.');
  }
  const body = {};
  if (flags.url) body.originalUrl = String(flags.url);
  if (flags.label !== undefined && flags.label !== true) body.label = String(flags.label);
  if (flags.tags !== undefined && flags.tags !== true) body.tags = parseTags(flags.tags) || [];
  if (flags.pause) body.isActive = false;
  else if (flags.resume) body.isActive = true;
  if (flags['expires-at']) body.expiresAt = String(flags['expires-at']);

  if (Object.keys(body).length === 0) {
    throw new Error('Provide at least one field to update (--url, --pause, --resume, --label, --tags, --expires-at).');
  }

  const res = await apiFetch(`/api/links/${encodeURIComponent(slug)}`, {
    method: 'PATCH',
    body: JSON.stringify(body),
  });
  const data = await readJsonResponse(res);
  if (flags.json) return printJson(data);

  const link = data.link || data.entry || data;
  console.log(`Updated ${slug}: active=${link.isActive !== false}, url=${link.originalUrl || '-'}`);
}

async function cmdLinkDelete(positionals, flags) {
  const slug = positionals[0] || flags.slug;
  if (!slug || typeof slug !== 'string') {
    throw new Error('Missing required <slug> argument.');
  }
  const res = await apiFetch(`/api/links/${encodeURIComponent(slug)}`, {
    method: 'DELETE',
  });
  const data = await readJsonResponse(res);
  if (flags.json) return printJson(data);
  console.log(`Deleted link: ${slug}`);
}

function getHeader(headers, names) {
  for (const name of names) {
    const val = headers.get(name);
    if (val) return val;
  }
  return null;
}

async function cmdQrCreate(flags) {
  const url = flags.url;
  if (!url || typeof url !== 'string') {
    throw new Error('Missing required option: --url <url>');
  }

  const outPath = typeof flags.out === 'string' ? flags.out : null;
  const reqFormat = (typeof flags.format === 'string' ? flags.format.toLowerCase() : 'png');
  if (!['png', 'svg', 'dataurl'].includes(reqFormat)) {
    throw new Error(`Unsupported --format "${reqFormat}". Use png or svg.`);
  }

  const effectiveFormat = !outPath && reqFormat === 'png' ? 'dataurl' : reqFormat;
  const body = {
    url,
    format: effectiveFormat,
    size: flags.size ? Number(flags.size) : 1024,
    fg: typeof flags.fg === 'string' ? flags.fg : '#18181b',
    bg: typeof flags.bg === 'string' ? flags.bg : '#ffffff',
    ec: typeof flags.ec === 'string' ? flags.ec.toUpperCase() : 'H',
    margin: flags.margin !== undefined ? Number(flags.margin) : 2,
    track: Boolean(flags.track),
    source: 'cli',
    ...(flags.slug && { slug: String(flags.slug) }),
    ...(flags.label && { label: String(flags.label) }),
    ...(flags.tags && { tags: parseTags(flags.tags) }),
    ...(flags.password && { password: String(flags.password) }),
  };

  const wantJsonEndpoint = !outPath && (Boolean(flags.json) || effectiveFormat === 'dataurl');
  const endpoint = wantJsonEndpoint ? '/api/qr?json=1' : '/api/qr';

  const res = await apiFetch(endpoint, {
    method: 'POST',
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    await readJsonResponse(res);
  }

  const contentType = (res.headers.get('content-type') || '').toLowerCase();

  if (outPath) {
    const resolved = path.resolve(outPath);
    fs.mkdirSync(path.dirname(resolved), { recursive: true });

    let slug = getHeader(res.headers, ['x-genqr-slug', 'x-qr-slug', 'x-slug']);
    let shortUrl = getHeader(res.headers, ['x-genqr-short-url', 'x-short-url', 'x-shorturl']);
    let bytes = 0;

    if (contentType.includes('application/json')) {
      const data = await res.json();
      slug = slug || data.slug || (data.link && data.link.slug) || null;
      shortUrl = shortUrl || data.shortUrl || (data.link && data.link.shortUrl) || null;
      let buf;
      if (data.svg) {
        buf = Buffer.from(data.svg, 'utf8');
      } else if (data.dataUrl || data.dataurl) {
        const b64 = String(data.dataUrl || data.dataurl).split(',')[1] || '';
        buf = Buffer.from(b64, 'base64');
      } else {
        throw new Error('Unexpected JSON response from /api/qr when writing file.');
      }
      fs.writeFileSync(resolved, buf);
      bytes = buf.length;
    } else {
      const arr = await res.arrayBuffer();
      const buf = Buffer.from(arr);
      fs.writeFileSync(resolved, buf);
      bytes = buf.length;
    }

    const result = {
      ok: true,
      filePath: resolved,
      format: reqFormat,
      bytes,
      track: body.track,
      ...(slug && { slug }),
      ...(shortUrl && { shortUrl }),
    };

    if (flags.json) return printJson(result);
    console.log(`QR code saved: ${resolved} (${bytes} bytes)`);
    if (slug) console.log(`  Slug:      ${slug}`);
    if (shortUrl) console.log(`  Short URL: ${shortUrl}`);
    return;
  }

  if (contentType.includes('application/json')) {
    const data = await res.json();
    if (flags.json) return printJson(data);
    console.log(`QR code generated (${effectiveFormat}):`);
    if (data.slug) console.log(`  Slug:      ${data.slug}`);
    if (data.shortUrl) console.log(`  Short URL: ${data.shortUrl}`);
    if (data.dataUrl || data.dataurl) console.log(`  Data URL:  ${String(data.dataUrl || data.dataurl).slice(0, 80)}...`);
    if (data.svg) console.log(data.svg);
    return;
  }

  const text = await res.text();
  if (flags.json) {
    return printJson({
      ok: true,
      format: effectiveFormat,
      slug: getHeader(res.headers, ['x-genqr-slug', 'x-qr-slug', 'x-slug']),
      shortUrl: getHeader(res.headers, ['x-genqr-short-url', 'x-short-url', 'x-shorturl']),
      content: text,
    });
  }
  process.stdout.write(text + (text.endsWith('\n') ? '' : '\n'));
}

function splitShellArgs(line) {
  const args = [];
  let cur = '';
  let quote = null;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quote) {
      if (ch === quote) quote = null;
      else if (ch === '\\' && quote === '"' && i + 1 < line.length) cur += line[++i];
      else cur += ch;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (/\s/.test(ch)) {
      if (cur.length > 0) {
        args.push(cur);
        cur = '';
      }
    } else {
      cur += ch;
    }
  }
  if (cur.length > 0) args.push(cur);
  return args;
}

async function dispatch(argv) {
  const { positionals, flags } = parseArgs(argv);

  if (flags.version) {
    console.log(VERSION);
    return;
  }
  if (flags.help || positionals[0] === 'help') {
    printUsage();
    return;
  }

  const [group, action, ...rest] = positionals;

  if (!group || group === 'repl') {
    await runRepl();
    return;
  }

  if (group === 'doctor') return cmdDoctor(flags);

  if (group === 'link') {
    if (action === 'create') return cmdLinkCreate(flags);
    if (action === 'list') return cmdLinkList(flags);
    if (action === 'stats') return cmdLinkStats(rest, flags);
    if (action === 'update') return cmdLinkUpdate(rest, flags);
    if (action === 'delete') return cmdLinkDelete(rest, flags);
    throw new Error(`Unknown link action "${action || ''}". Try: create, list, stats, update, delete.`);
  }

  if (group === 'qr') {
    if (action === 'create') return cmdQrCreate(flags);
    throw new Error(`Unknown qr action "${action || ''}". Try: create.`);
  }

  throw new Error(`Unknown command "${group}". Run with --help for usage.`);
}

async function runRepl() {
  const { baseUrl } = getConfig();
  console.log(`GenQR Interactive REPL v${VERSION} (${baseUrl})`);
  console.log(`Type "help" for commands, "exit" to quit.`);

  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
    prompt: 'genqr> ',
  });

  rl.prompt();
  for await (const line of rl) {
    const trimmed = line.trim();
    if (!trimmed) {
      rl.prompt();
      continue;
    }
    if (trimmed === 'exit' || trimmed === 'quit' || trimmed === '.exit') {
      rl.close();
      break;
    }
    const tokens = splitShellArgs(trimmed);
    if (tokens[0] === 'repl') {
      console.log('Already in REPL mode.');
      rl.prompt();
      continue;
    }
    try {
      await dispatch(tokens);
    } catch (err) {
      console.error(`Error: ${err.message}`);
    }
    rl.prompt();
  }
}

dispatch(process.argv.slice(2)).catch((err) => {
  const wantsJson = process.argv.includes('--json');
  if (wantsJson) {
    printJson({ ok: false, error: err.message, ...(err.status && { status: err.status }) });
  } else {
    console.error(`Error: ${err.message}`);
  }
  process.exit(1);
});
