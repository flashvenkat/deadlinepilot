# Independent Security Audit — DeadlinePilot

## 1. SSRF, DNS & Redirect Controls (`src/lib/security.ts`)
- **HTTPS Enforcement:** Rejects `http://`, `file://`, `ftp://`, and credentialed URLs (`user:pass@`).
- **IPv4 & IPv6 Private/Metadata Blocking:** Blocks `127.0.0.0/8`, `10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`, `169.254.0.0/16` (cloud metadata), `0.0.0.0/8`, `100.64.0.0/10`, `::1`, `::ffff:127.0.0.1`, `fc00::/7`, `fe80::/10`, `.local`, `.internal`, and `.localhost`.
- **Pre-Fetch DNS Validation:** Resolves hostnames via `dns.lookup(..., { all: true })` and blocks any hostname resolving to a private/reserved IP.
- **Manual Redirect Validation:** Uses `redirect: "manual"` and re-validates every `Location` hop (max `3` hops).
- **Timeouts & Size Caps:** `8000ms` fetch timeout (`4000ms` health probe) and `200 KB` response body cap.

## 2. Prompt-Injection & API Abuse Prevention
- **Untrusted Data Isolation:** External text is sanitized and wrapped in `<UNTRUSTED_DATA>` delimiters; LLM outputs are validated via strict `zod` schemas.
- **Rate Limiting (`src/lib/rate-limit.ts`):** Enforces `20 requests/minute` per client IP on `/api/agent/verify`.

## 3. Dependency Vulnerability Scan (`npm audit --omit=dev`)
- **Findings:** `postcss <=8.5.22` (transitive via `next@15.5.x`) and `zod <4.6.6` (`GHSA-mrhx-c7xc-m3w5` oversized-collection DoS).
- **Mitigation:** All `zod` schemas in DeadlinePilot enforce strict `.max()` bounds (`max(12)` arrays, `max(3500)` strings), preventing oversized collection exhaustion without a breaking major upgrade to Next 16 / Zod 4.
