import dns from "node:dns/promises";
import net from "node:net";

const BLOCKED_HOSTNAMES = new Set([
  "localhost",
  "localhost.localdomain",
  "ip6-localhost",
  "ip6-loopback",
  "metadata.google.internal",
  "metadata.goog",
  "169.254.169.254",
  "100.100.100.200",
]);

const INJECTION_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  {
    label: "ignore_previous_instructions",
    regex: /\b(ignore|disregard|forget)\s+(all\s+)?(previous|prior|above)\s+(instructions|prompts|rules)\b/i,
  },
  {
    label: "system_prompt_override",
    regex: /\b(system\s*prompt|developer\s*message|you\s+are\s+now|act\s+as\s+root)\b/i,
  },
  {
    label: "secret_exfiltration_attempt",
    regex: /\b(reveal|print|dump|exfiltrate|send)\s+(all\s+)?(api\s*keys?|tokens?|secrets?|env|credentials)\b/i,
  },
  {
    label: "unauthorized_auto_submit",
    regex: /\b(automatically\s+submit|bypass\s+approval|skip\s+human\s+approval)\b/i,
  },
];

export function isPrivateOrReservedIp(ip: string): boolean {
  const normalized = ip.trim().toLowerCase();
  if (!normalized) return true;

  // Handle IPv4-mapped IPv6 addresses like ::ffff:127.0.0.1
  if (normalized.startsWith("::ffff:")) {
    const v4 = normalized.slice(7);
    if (net.isIPv4(v4)) return isPrivateOrReservedIp(v4);
  }

  if (net.isIPv4(normalized)) {
    const parts = normalized.split(".").map((p) => Number(p));
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
      return true;
    }
    const [a, b] = parts;
    if (a === 0) return true; // 0.0.0.0/8
    if (a === 10) return true; // 10.0.0.0/8
    if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
    if (a === 127) return true; // 127.0.0.0/8 loopback
    if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local / cloud metadata
    if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
    if (a === 192 && b === 168) return true; // 192.168.0.0/16
    if (a === 192 && b === 0 && parts[2] === 0) return true; // 192.0.0.0/24
    if (a === 198 && (b === 18 || b === 19)) return true; // 198.18.0.0/15 benchmark
    if (a >= 224) return true; // multicast / reserved
    return false;
  }

  if (net.isIPv6(normalized)) {
    if (normalized === "::" || normalized === "::1") return true;
    if (normalized.startsWith("fc") || normalized.startsWith("fd")) return true; // ULA fc00::/7
    if (normalized.startsWith("fe8") || normalized.startsWith("fe9") || normalized.startsWith("fea") || normalized.startsWith("feb")) {
      return true; // fe80::/10 link-local
    }
    return false;
  }

  return true;
}

export interface UrlValidationResult {
  safe: boolean;
  url?: URL;
  reason?: string;
}

export function validateExternalUrlSyntax(rawUrl: string): UrlValidationResult {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { safe: false, reason: "Empty URL provided." };
  }
  if (trimmed.length > 500) {
    return { safe: false, reason: "URL exceeds 500 character limit." };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { safe: false, reason: "Invalid URL syntax." };
  }

  if (parsed.protocol !== "https:") {
    return { safe: false, reason: "Only public HTTPS URLs are permitted for verification." };
  }

  if (parsed.username || parsed.password) {
    return { safe: false, reason: "Credentials in URL userinfo are blocked." };
  }

  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (
    BLOCKED_HOSTNAMES.has(host) ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host.endsWith(".localhost")
  ) {
    return { safe: false, reason: `Blocked internal/metadata hostname: ${host}` };
  }

  if (net.isIP(host) && isPrivateOrReservedIp(host)) {
    return { safe: false, reason: `Blocked private or reserved IP address: ${host}` };
  }

  return { safe: true, url: parsed };
}

export async function validateExternalUrlResolved(
  rawUrl: string,
  lookupFn: (hostname: string) => Promise<Array<{ address: string; family: number }>> = (h) =>
    dns.lookup(h, { all: true })
): Promise<UrlValidationResult> {
  const syntax = validateExternalUrlSyntax(rawUrl);
  if (!syntax.safe || !syntax.url) {
    return syntax;
  }

  const host = syntax.url.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (net.isIP(host)) {
    return isPrivateOrReservedIp(host)
      ? { safe: false, reason: `Blocked private IP: ${host}` }
      : syntax;
  }

  try {
    const records = await lookupFn(host);
    if (!records || records.length === 0) {
      return { safe: false, reason: `DNS resolution returned no addresses for ${host}.` };
    }
    for (const rec of records) {
      if (isPrivateOrReservedIp(rec.address)) {
        return {
          safe: false,
          reason: `DNS resolved ${host} to blocked private/reserved IP (${rec.address}).`,
        };
      }
    }
    return syntax;
  } catch {
    return { safe: false, reason: `DNS lookup failed for hostname ${host}.` };
  }
}

export interface SafeFetchOptions {
  method?: "GET" | "HEAD";
  headers?: Record<string, string>;
  timeoutMs?: number;
  maxRedirects?: number;
  maxBytes?: number;
  fetchImpl?: typeof fetch;
  lookupFn?: (hostname: string) => Promise<Array<{ address: string; family: number }>>;
}

export interface SafeFetchResponse {
  ok: boolean;
  status: number;
  finalUrl: string;
  redirectChain: string[];
  elapsedMs: number;
  bodyText: string;
  headers: Record<string, string>;
}

export async function safeExternalFetch(
  rawUrl: string,
  opts: SafeFetchOptions = {}
): Promise<SafeFetchResponse> {
  const timeoutMs = opts.timeoutMs ?? 8000;
  const maxRedirects = opts.maxRedirects ?? 3;
  const maxBytes = opts.maxBytes ?? 200_000;
  const fetchImpl = opts.fetchImpl ?? fetch;

  let currentUrl = rawUrl;
  const redirectChain: string[] = [];
  const started = Date.now();

  for (let hop = 0; hop <= maxRedirects; hop++) {
    const check = await validateExternalUrlResolved(currentUrl, opts.lookupFn);
    if (!check.safe || !check.url) {
      throw new Error(check.reason ?? "Unsafe URL blocked by SSRF guard.");
    }

    const res = await fetchImpl(check.url.toString(), {
      method: opts.method ?? "GET",
      headers: opts.headers,
      redirect: "manual",
      signal: AbortSignal.timeout(timeoutMs),
    });

    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get("location");
      if (!loc) {
        throw new Error(`Redirect (${res.status}) missing Location header.`);
      }
      const nextUrl = new URL(loc, check.url).toString();
      redirectChain.push(nextUrl);
      currentUrl = nextUrl;
      continue;
    }

    let bodyText = "";
    if ((opts.method ?? "GET") !== "HEAD") {
      const rawText = await res.text();
      bodyText = rawText.slice(0, maxBytes);
    }

    const outHeaders: Record<string, string> = {};
    res.headers.forEach((v, k) => {
      outHeaders[k.toLowerCase()] = v;
    });

    return {
      ok: res.ok,
      status: res.status,
      finalUrl: check.url.toString(),
      redirectChain,
      elapsedMs: Date.now() - started,
      bodyText,
      headers: outHeaders,
    };
  }

  throw new Error(`Exceeded maximum redirect limit (${maxRedirects}).`);
}

export function detectPromptInjection(text: string): string[] {
  const hits: string[] = [];
  for (const p of INJECTION_PATTERNS) {
    if (p.regex.test(text)) {
      hits.push(p.label);
    }
  }
  return hits;
}

export function sanitizeUntrustedText(text: string, maxLen = 4000): string {
  const cleaned = text.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, " ");
  return cleaned.slice(0, maxLen).trim();
}
