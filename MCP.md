# GenQR MCP Server

GenQR includes a zero-dependency Model Context Protocol (MCP) stdio server (`mcp/server.mjs`) so Antigravity and other MCP clients can generate tracked QR codes, create/update short links, and inspect scan analytics directly.

---

## Antigravity `mcp_config.json` Setup

Add the following entry under `"mcpServers"` in your Antigravity `mcp_config.json` (typically `C:\Users\<YOUR_USER>\.gemini\antigravity\mcp_config.json`):

```json
{
  "mcpServers": {
    "genqr": {
      "command": "node",
      "args": [
        "C:\\Users\\MELVILLE\\Desktop\\Vibe\\QR Code gen\\mcp\\server.mjs"
      ],
      "env": {
        "GENQR_BASE_URL": "https://genqr.steigeronline.co.za"
      }
    }
  }
}
```

### Optional Environment Variables
- `GENQR_BASE_URL` — Defaults to `https://genqr.steigeronline.co.za`. Set to `http://localhost:3000` when testing against a local Next.js dev server.
- `GENQR_API_KEY` — Optional API key sent as `x-api-key` if your deployment enables API key protection.

---

## Exposed Tools (7)

| Tool | Purpose |
| :--- | :--- |
| `genqr_doctor` | Check GenQR service health, connectivity, storage mode (`redis` vs `file`), and total tracked links. |
| `genqr_create_qr` | Generate a PNG or SVG QR code (`track: true` by default) with custom colors, size, error correction, optional slug/label/tags/password, and optional `outputPath` to write directly to disk. |
| `genqr_shorten_link` | Create a tracked short link (`url`, optional `slug`, `label`, `tags`, `password`, `expiresAt`). |
| `genqr_list_links` | List tracked QR codes and short links with `hasBeenUsed`, `clicks`, `uniqueClicks`, and `lastScannedAt` (supports `search`, `tag`, `used`, `status`). |
| `genqr_get_stats` | Get full analytics for a `slug` (used/unused status, 14-day timeline, devices, OS, browsers, countries, referrers, recent scans). |
| `genqr_update_link` | Update destination URL (dynamic QR redirect), pause/resume (`isActive`), or edit `label`, `tags`, or `expiresAt`. |
| `genqr_delete_link` | Delete a tracked link or QR code by `slug`. |

---

## Running Locally

```powershell
npm run mcp
```

The server communicates over `stdin`/`stdout` using newline-delimited JSON-RPC 2.0 (`initialize`, `notifications/initialized`, `tools/list`, `tools/call`, `ping`).
