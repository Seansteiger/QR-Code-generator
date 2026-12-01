# GenQR CLI Manual

GenQR includes a zero-dependency Node.js command-line tool (`bin/cli.cjs`) and PowerShell wrapper (`bin/cli.ps1`) for creating QR codes, managing tracked short links, and checking scan analytics directly from your terminal.

---

## Configuration

| Variable | Default | Description |
| :--- | :--- | :--- |
| `GENQR_BASE_URL` | `https://genqr.steigeronline.co.za` | Target GenQR server URL (override for local dev, e.g. `http://localhost:3000`) |
| `GENQR_API_KEY` | *(unset)* | Optional API key sent in the `x-api-key` request header |

### Override `GENQR_BASE_URL` for local testing

**PowerShell:**
```powershell
$env:GENQR_BASE_URL = "http://localhost:3000"
node bin/cli.cjs doctor
```

**Bash / macOS / Linux:**
```bash
GENQR_BASE_URL="http://localhost:3000" node bin/cli.cjs doctor
```

---

## Global Installation (`npm link`)

To run `genqr` or `cli-genqr` from any folder on your computer:

```powershell
npm link
```

After linking, you can run `genqr doctor`, `genqr link list`, or `cli-genqr --help` anywhere. On Windows, you can also run `.\bin\cli.ps1` directly from the repo root.

---

## Commands

Every command supports `--json` for clean, machine-readable JSON output.

### 1. `doctor` — Check Service Health

Verifies connectivity to `GENQR_BASE_URL`, `/api/health`, active storage mode (`redis` vs `file`), and total tracked links.

```powershell
genqr doctor
genqr doctor --json
```

### 2. `qr create` — Generate a QR Code

Generates a PNG or SVG QR code and optionally enables click/scan tracking (`--track`).

```powershell
# Save a tracked PNG QR code to disk
genqr qr create --url https://example.com --track --slug launch --label "Launch Flyer" --tags print,2026 --out ./qr.png

# Save a custom-styled SVG QR code
genqr qr create --url https://example.com --format svg --size 512 --fg "#0f172a" --bg "#ffffff" --ec H --out ./qr.svg

# Return JSON payload (includes data URL / SVG + tracking metadata)
genqr qr create --url https://example.com --track --json
```

Options:
- `--url <url>` *(required)* — Destination URL.
- `--track` — Create a tracked short link and point the QR code to it.
- `--slug <alias>` — Custom short-link alias when tracking.
- `--label <name>` — Human-friendly campaign label.
- `--tags a,b` — Comma-separated tags.
- `--password <pw>` — Password-protect the tracked link.
- `--format png|svg` — Output image format (default: `png`).
- `--size <px>` — Width/height in pixels (default: `1024`).
- `--fg <hex>` — Foreground color (default: `#18181b`).
- `--bg <hex>` — Background color (default: `#ffffff`).
- `--ec L|M|Q|H` — Error correction level (default: `H`).
- `--margin <n>` — Quiet-zone margin modules (default: `2`).
- `--out <path>` — Write binary PNG or SVG file directly to disk.
- `--json` — Print JSON output.

### 3. `link create` — Create a Tracked Short Link

```powershell
genqr link create --url https://example.com/pricing --slug pricing --label "Pricing Page" --tags web,sales
genqr link create --url https://example.com/vip --password secret --json
```

### 4. `link list` — List Tracked Links

```powershell
genqr link list
genqr link list --used
genqr link list --unused --search launch
genqr link list --status paused --json
```

### 5. `link stats <slug>` — Inspect Scan Analytics

Shows whether a code/link has been used (`USED` / `UNUSED`), total & unique scans, first/last scan timestamps, top devices/countries/referrers, and recent scan events.

```powershell
genqr link stats launch
genqr link stats launch --json
```

### 6. `link update <slug>` — Update, Pause, or Resume a Link

Change where a dynamic QR code redirects without reprinting it, pause/resume it, or update its label/tags.

```powershell
genqr link update launch --url https://example.com/new-landing --label "Launch v2"
genqr link update launch --pause
genqr link update launch --resume --json
```

### 7. `link delete <slug>` — Delete a Link

```powershell
genqr link delete launch
genqr link delete launch --json
```

### 8. `repl` — Interactive Mode

Run `genqr` with no arguments (or `genqr repl`) to open an interactive `genqr> ` prompt supporting all commands above, plus `help` and `exit`.

```powershell
genqr
```
