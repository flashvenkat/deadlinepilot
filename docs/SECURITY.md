# Security Architecture — DeadlinePilot

DeadlinePilot treats all competition text, URLs, and external HTTP responses as **untrusted data**.

## Implemented Controls (`src/lib/security.ts` & `src/lib/rate-limit.ts`)

1. **SSRF & Internal Network Blocking:**
   - Enforces `https:` only for external verification requests.
   - Blocks `localhost`, `.local`, `.internal`, `.localhost`, credentialed URLs (`user:pass@`), and private/reserved IPv4/IPv6 ranges (`127.0.0.0/8`, `10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`, `169.254.0.0/16` cloud metadata, `::1`, `fc00::/7`, `fe80::/10`).
2. **DNS Resolution & Redirect Validation:**
   - Resolves hostnames via `dns.lookup(..., { all: true })` before fetching and rejects any hostname resolving to private/reserved IPs.
   - Uses `redirect: "manual"` and re-validates every `Location` hop (max 3 redirects).
3. **Bounded Resource Limits:**
   - Request timeouts (`8000 ms` default, `4000 ms` health probe), response body cap (`200 KB`), URL length cap (`500` chars), and per-IP rate limiting (`20 req/min` on `/api/agent/verify`).
4. **Prompt-Injection Defense:**
   - Detects override/exfiltration patterns (`ignore previous instructions`, `reveal API keys`, `bypass approval`), wraps untrusted text in `<UNTRUSTED_DATA>` delimiters for LLMs, and validates LLM outputs with strict `zod` schemas.
5. **Secret Protection & Human Approval Boundary:**
   - API keys remain strictly server-side (`process.env`). External submissions require explicit human approval.
