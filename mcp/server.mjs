import fs from 'node:fs';
import path from 'node:path';

const SERVER_INFO = {
  name: 'genqr-mcp',
  version: '0.1.0',
};

const SUPPORTED_PROTOCOLS = ['2025-03-26', '2024-11-05'];

function getConfig() {
  const baseUrl = (process.env.GENQR_BASE_URL || 'https://genqr.steigeronline.co.za').replace(/\/+$/, '');
  const apiKey = (process.env.GENQR_API_KEY || '').trim();
  return { baseUrl, apiKey };
}

async function apiFetch(endpoint, options = {}) {
  const { baseUrl, apiKey } = getConfig();
  const url = `${baseUrl}${endpoint.startsWith('/') ? endpoint : `/${endpoint}`}`;
  const headers = { ...(options.headers || {}) };
  if (apiKey) headers['x-api-key'] = apiKey;
  if (options.body && !headers['content-type'] && !headers['Content-Type']) {
    headers['content-type'] = 'application/json';
  }
  const res = await fetch(url, { ...options, headers });
  return res;
}

async function readJsonOrThrow(res) {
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

function normalizeTags(tags) {
  if (!tags) return undefined;
  if (Array.isArray(tags)) {
    const list = tags.map((t) => String(t).trim()).filter(Boolean);
    return list.length ? list : undefined;
  }
  if (typeof tags === 'string') {
    const list = tags.split(',').map((t) => t.trim()).filter(Boolean);
    return list.length ? list : undefined;
  }
  return undefined;
}

function getHeader(headers, names) {
  for (const name of names) {
    const val = headers.get(name);
    if (val) return val;
  }
  return null;
}

const TOOLS = [
  {
    name: 'genqr_doctor',
    description: 'Check live GenQR service status, connectivity, storage mode (redis vs file), and total tracked links.',
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false,
    },
  },
  {
    name: 'genqr_create_qr',
    description: 'Generate a PNG or SVG QR code for any website (tracked by default so scans are recorded). Optionally saves the PNG/SVG directly to outputPath on disk.',
    inputSchema: {
      type: 'object',
      properties: {
        url: { type: 'string', description: 'Destination website URL (http/https).' },
        track: { type: 'boolean', description: 'Create a tracked short link for scan analytics (default: true).', default: true },
        slug: { type: 'string', description: 'Optional custom short-link alias when tracking.' },
        label: { type: 'string', description: 'Optional campaign label.' },
        tags: {
          oneOf: [
            { type: 'array', items: { type: 'string' } },
            { type: 'string' },
          ],
          description: 'Optional tags (array of strings or comma-separated string).',
        },
        password: { type: 'string', description: 'Optional password protection for the tracked link.' },
        format: { type: 'string', enum: ['png', 'svg'], description: 'Image format (default: png).', default: 'png' },
        size: { type: 'number', description: 'Output size in pixels (default: 1024).', default: 1024 },
        fg: { type: 'string', description: 'Foreground hex color (default: #18181b).', default: '#18181b' },
        bg: { type: 'string', description: 'Background hex color (default: #ffffff).', default: '#ffffff' },
        ec: { type: 'string', enum: ['L', 'M', 'Q', 'H'], description: 'Error correction level (default: H).', default: 'H' },
        margin: { type: 'number', description: 'Quiet-zone margin modules (default: 2).', default: 2 },
        outputPath: { type: 'string', description: 'Optional local file path to save the generated PNG or SVG directly to disk.' },
      },
      required: ['url'],
      additionalProperties: false,
    },
  },
  {
    name: 'genqr_shorten_link',
    description: 'Create a tracked short link for any website.',
    inputSchema: {
      type: 'object',
      properties: {
        url: { type: 'string', description: 'Destination website URL (http/https).' },
        slug: { type: 'string', description: 'Optional custom short-link alias.' },
        label: { type: 'string', description: 'Optional label for this link.' },
        tags: {
          oneOf: [
            { type: 'array', items: { type: 'string' } },
            { type: 'string' },
          ],
          description: 'Optional tags (array of strings or comma-separated string).',
        },
        password: { type: 'string', description: 'Optional password protection.' },
        expiresAt: { type: 'string', description: 'Optional ISO-8601 expiration timestamp.' },
      },
      required: ['url'],
      additionalProperties: false,
    },
  },
  {
    name: 'genqr_list_links',
    description: 'List all tracked QR codes and short links with hasBeenUsed, clicks, uniqueClicks, and lastScannedAt.',
    inputSchema: {
      type: 'object',
      properties: {
        search: { type: 'string', description: 'Search query matching slug, URL, or label.' },
        tag: { type: 'string', description: 'Filter by tag.' },
        used: { type: 'boolean', description: 'Filter by whether the link/QR has been scanned (true = used, false = unused).' },
        status: { type: 'string', enum: ['active', 'paused'], description: 'Filter by active or paused status.' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'genqr_get_stats',
    description: 'Get full tracking & scan analytics for a slug (used/unused status, 14-day timeline, devices, OS, browsers, countries, referrers, recent scans).',
    inputSchema: {
      type: 'object',
      properties: {
        slug: { type: 'string', description: 'Short-link slug to inspect.' },
      },
      required: ['slug'],
      additionalProperties: false,
    },
  },
  {
    name: 'genqr_update_link',
    description: 'Update destination URL (dynamic QR redirect), pause/resume, or edit label/tags/expiration for a tracked link.',
    inputSchema: {
      type: 'object',
      properties: {
        slug: { type: 'string', description: 'Short-link slug to update.' },
        originalUrl: { type: 'string', description: 'New destination URL.' },
        isActive: { type: 'boolean', description: 'Set false to pause or true to resume the link.' },
        label: { type: 'string', description: 'Updated label.' },
        tags: {
          oneOf: [
            { type: 'array', items: { type: 'string' } },
            { type: 'string' },
          ],
          description: 'Updated tags.',
        },
        expiresAt: { type: 'string', description: 'Updated ISO-8601 expiration timestamp.' },
      },
      required: ['slug'],
      additionalProperties: false,
    },
  },
  {
    name: 'genqr_delete_link',
    description: 'Delete a tracked link / QR code by slug.',
    inputSchema: {
      type: 'object',
      properties: {
        slug: { type: 'string', description: 'Short-link slug to delete.' },
      },
      required: ['slug'],
      additionalProperties: false,
    },
  },
];

async function handleToolCall(name, args = {}) {
  switch (name) {
    case 'genqr_doctor': {
      const { baseUrl, apiKey } = getConfig();
      const started = Date.now();
      const healthRes = await apiFetch('/api/health');
      const health = await readJsonOrThrow(healthRes);
      const latencyMs = Date.now() - started;

      let totalLinks = health.totalLinks ?? health.linksCount ?? health.linkCount ?? null;
      if (totalLinks === null) {
        try {
          const linksRes = await apiFetch('/api/links');
          const linksData = await readJsonOrThrow(linksRes);
          const list = Array.isArray(linksData) ? linksData : (linksData.links || linksData.items || []);
          totalLinks = list.length;
        } catch {
          totalLinks = null;
        }
      }

      const result = {
        ok: true,
        baseUrl,
        apiKeyConfigured: Boolean(apiKey),
        latencyMs,
        storageMode: health.storageMode || health.storage || health.mode || 'unknown',
        totalLinks,
        health,
      };
      return { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] };
    }

    case 'genqr_create_qr': {
      if (!args.url || typeof args.url !== 'string') {
        throw new Error('Missing required argument: url');
      }
      const reqFormat = (args.format || 'png').toLowerCase();
      if (!['png', 'svg'].includes(reqFormat)) {
        throw new Error(`Unsupported format "${reqFormat}". Use png or svg.`);
      }
      const track = args.track !== undefined ? Boolean(args.track) : true;
      const tags = normalizeTags(args.tags);
      const outputPath = typeof args.outputPath === 'string' && args.outputPath.trim() ? args.outputPath.trim() : null;

      const effectiveFormat = !outputPath && reqFormat === 'png' ? 'dataurl' : reqFormat;
      const payload = {
        url: args.url,
        format: effectiveFormat,
        size: args.size ?? 1024,
        fg: args.fg || '#18181b',
        bg: args.bg || '#ffffff',
        ec: (args.ec || 'H').toUpperCase(),
        margin: args.margin ?? 2,
        track,
        source: 'mcp',
        ...(args.slug && { slug: String(args.slug) }),
        ...(args.label && { label: String(args.label) }),
        ...(tags && { tags }),
        ...(args.password && { password: String(args.password) }),
      };

      const endpoint = outputPath ? '/api/qr' : '/api/qr?json=1';
      const res = await apiFetch(endpoint, {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        await readJsonOrThrow(res);
      }

      const contentType = (res.headers.get('content-type') || '').toLowerCase();
      let slug = getHeader(res.headers, ['x-genqr-slug', 'x-qr-slug', 'x-slug']);
      let shortUrl = getHeader(res.headers, ['x-genqr-short-url', 'x-short-url', 'x-shorturl']);

      if (outputPath) {
        const resolved = path.resolve(outputPath);
        fs.mkdirSync(path.dirname(resolved), { recursive: true });
        let buf;
        if (contentType.includes('application/json')) {
          const data = await res.json();
          slug = slug || data.slug || (data.link && data.link.slug) || null;
          shortUrl = shortUrl || data.shortUrl || (data.link && data.link.shortUrl) || null;
          if (data.svg) {
            buf = Buffer.from(data.svg, 'utf8');
          } else if (data.dataUrl || data.dataurl) {
            const b64 = String(data.dataUrl || data.dataurl).split(',')[1] || '';
            buf = Buffer.from(b64, 'base64');
          } else {
            throw new Error('Unexpected JSON response from /api/qr when saving file.');
          }
        } else {
          buf = Buffer.from(await res.arrayBuffer());
        }
        fs.writeFileSync(resolved, buf);
        const summary = {
          ok: true,
          outputPath: resolved,
          format: reqFormat,
          bytes: buf.length,
          track,
          ...(slug && { slug }),
          ...(shortUrl && { shortUrl }),
        };
        return { content: [{ type: 'text', text: JSON.stringify(summary, null, 2) }] };
      }

      if (contentType.includes('application/json')) {
        const data = await res.json();
        const rawDataUrl = data.dataUrl || data.dataurl;
        if (rawDataUrl && typeof rawDataUrl === 'string' && rawDataUrl.includes('base64,')) {
          const base64 = rawDataUrl.split('base64,')[1];
          const meta = { ...data };
          delete meta.dataUrl;
          delete meta.dataurl;
          return {
            content: [
              { type: 'text', text: JSON.stringify({ ok: true, format: 'png', track, ...meta }, null, 2) },
              { type: 'image', data: base64, mimeType: 'image/png' },
            ],
          };
        }
        return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] };
      }

      if (reqFormat === 'svg') {
        const svgText = await res.text();
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify({
                ok: true,
                format: 'svg',
                track,
                ...(slug && { slug }),
                ...(shortUrl && { shortUrl }),
                svg: svgText,
              }, null, 2),
            },
          ],
        };
      }

      const buf = Buffer.from(await res.arrayBuffer());
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({
              ok: true,
              format: 'png',
              bytes: buf.length,
              track,
              ...(slug && { slug }),
              ...(shortUrl && { shortUrl }),
            }, null, 2),
          },
          { type: 'image', data: buf.toString('base64'), mimeType: 'image/png' },
        ],
      };
    }

    case 'genqr_shorten_link': {
      if (!args.url || typeof args.url !== 'string') {
        throw new Error('Missing required argument: url');
      }
      const tags = normalizeTags(args.tags);
      const body = {
        url: args.url,
        source: 'mcp',
        ...(args.slug && { customSlug: String(args.slug) }),
        ...(args.label && { label: String(args.label) }),
        ...(tags && { tags }),
        ...(args.password && { password: String(args.password) }),
        ...(args.expiresAt && { expiresAt: String(args.expiresAt) }),
      };
      const res = await apiFetch('/api/shorten', {
        method: 'POST',
        body: JSON.stringify(body),
      });
      const data = await readJsonOrThrow(res);
      return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] };
    }

    case 'genqr_list_links': {
      const params = new URLSearchParams();
      if (args.search) params.set('q', String(args.search));
      if (args.tag) params.set('tag', String(args.tag));
      if (typeof args.used === 'boolean') params.set('used', String(args.used));
      if (args.status) params.set('status', String(args.status));
      const qs = params.toString();
      const res = await apiFetch(`/api/links${qs ? `?${qs}` : ''}`);
      const data = await readJsonOrThrow(res);
      return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] };
    }

    case 'genqr_get_stats': {
      if (!args.slug || typeof args.slug !== 'string') {
        throw new Error('Missing required argument: slug');
      }
      const res = await apiFetch(`/api/links/${encodeURIComponent(args.slug)}`);
      const data = await readJsonOrThrow(res);
      return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] };
    }

    case 'genqr_update_link': {
      if (!args.slug || typeof args.slug !== 'string') {
        throw new Error('Missing required argument: slug');
      }
      const body = {};
      if (args.originalUrl !== undefined) body.originalUrl = String(args.originalUrl);
      if (args.isActive !== undefined) body.isActive = Boolean(args.isActive);
      if (args.label !== undefined) body.label = String(args.label);
      if (args.tags !== undefined) body.tags = normalizeTags(args.tags) || [];
      if (args.expiresAt !== undefined) body.expiresAt = String(args.expiresAt);
      if (Object.keys(body).length === 0) {
        throw new Error('Provide at least one field to update (originalUrl, isActive, label, tags, expiresAt).');
      }
      const res = await apiFetch(`/api/links/${encodeURIComponent(args.slug)}`, {
        method: 'PATCH',
        body: JSON.stringify(body),
      });
      const data = await readJsonOrThrow(res);
      return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] };
    }

    case 'genqr_delete_link': {
      if (!args.slug || typeof args.slug !== 'string') {
        throw new Error('Missing required argument: slug');
      }
      const res = await apiFetch(`/api/links/${encodeURIComponent(args.slug)}`, {
        method: 'DELETE',
      });
      const data = await readJsonOrThrow(res);
      return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] };
    }

    default: {
      const err = new Error(`Unknown tool: ${name}`);
      err.code = -32601;
      throw err;
    }
  }
}

function sendJsonRpc(msg) {
  process.stdout.write(JSON.stringify(msg) + '\n');
}

function sendResult(id, result) {
  sendJsonRpc({ jsonrpc: '2.0', id, result });
}

function sendError(id, code, message, data) {
  sendJsonRpc({
    jsonrpc: '2.0',
    id: id ?? null,
    error: { code, message, ...(data !== undefined && { data }) },
  });
}

async function handleMessage(msg) {
  if (!msg || typeof msg !== 'object' || msg.jsonrpc !== '2.0' || typeof msg.method !== 'string') {
    if (msg && msg.id !== undefined) {
      sendError(msg.id, -32600, 'Invalid Request');
    }
    return;
  }

  const { id, method, params } = msg;
  const isNotification = id === undefined || id === null;

  if (method === 'notifications/initialized' || method === 'initialized' || method === 'notifications/cancelled') {
    return;
  }

  if (method === 'ping') {
    if (!isNotification) sendResult(id, {});
    return;
  }

  if (method === 'initialize') {
    const clientVersion = params && typeof params.protocolVersion === 'string' ? params.protocolVersion : null;
    const protocolVersion = clientVersion && SUPPORTED_PROTOCOLS.includes(clientVersion)
      ? clientVersion
      : SUPPORTED_PROTOCOLS[1];
    if (!isNotification) {
      sendResult(id, {
        protocolVersion,
        capabilities: { tools: {} },
        serverInfo: SERVER_INFO,
      });
    }
    return;
  }

  if (method === 'tools/list') {
    if (!isNotification) {
      sendResult(id, { tools: TOOLS });
    }
    return;
  }

  if (method === 'tools/call') {
    if (isNotification) return;
    const toolName = params && params.name;
    const toolArgs = (params && params.arguments) || {};
    try {
      const result = await handleToolCall(toolName, toolArgs);
      sendResult(id, result);
    } catch (err) {
      if (err.code === -32601) {
        sendError(id, -32601, err.message);
        return;
      }
      sendResult(id, {
        isError: true,
        content: [
          {
            type: 'text',
            text: JSON.stringify({
              error: err.message,
              ...(err.status && { status: err.status }),
              ...(err.data && { details: err.data }),
            }),
          },
        ],
      });
    }
    return;
  }

  if (!isNotification) {
    sendError(id, -32601, `Method not found: ${method}`);
  }
}

let buffer = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (chunk) => {
  buffer += chunk;
  let idx;
  while ((idx = buffer.indexOf('\n')) !== -1) {
    const line = buffer.slice(0, idx).replace(/\r$/, '').trim();
    buffer = buffer.slice(idx + 1);
    if (!line) continue;
    let parsed;
    try {
      parsed = JSON.parse(line);
    } catch (err) {
      sendError(null, -32700, `Parse error: ${err.message}`);
      continue;
    }
    handleMessage(parsed).catch((err) => {
      console.error('Unhandled MCP error:', err);
      if (parsed && parsed.id !== undefined) {
        sendError(parsed.id, -32603, err.message || 'Internal error');
      }
    });
  }
});

process.stdin.on('end', () => {
  if (buffer.trim()) {
    try {
      const parsed = JSON.parse(buffer.trim());
      handleMessage(parsed).catch((err) => console.error('Unhandled MCP error:', err));
    } catch (err) {
      sendError(null, -32700, `Parse error: ${err.message}`);
    }
  }
});
