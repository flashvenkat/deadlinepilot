import { DeliverableCheck } from "../types";
import { safeExternalFetch, SafeFetchOptions } from "../security";

export interface VideoVerifyInput {
  videoUrl: string;
  maxDurationSeconds?: number;
}

export function extractYouTubeVideoId(rawUrl: string): string | null {
  try {
    const u = new URL(rawUrl.trim());
    const host = u.hostname.toLowerCase();
    if (host === "youtu.be") {
      const id = u.pathname.split("/").filter(Boolean)[0];
      return id && /^[a-zA-Z0-9_-]{6,20}$/.test(id) ? id : null;
    }
    if (host === "www.youtube.com" || host === "youtube.com" || host === "m.youtube.com") {
      if (u.pathname === "/watch") {
        const v = u.searchParams.get("v");
        return v && /^[a-zA-Z0-9_-]{6,20}$/.test(v) ? v : null;
      }
      if (u.pathname.startsWith("/shorts/") || u.pathname.startsWith("/embed/")) {
        const id = u.pathname.split("/").filter(Boolean)[1];
        return id && /^[a-zA-Z0-9_-]{6,20}$/.test(id) ? id : null;
      }
    }
    return null;
  } catch {
    return null;
  }
}

export function parseIso8601DurationSeconds(iso: string): number | null {
  const m = iso.match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/i);
  if (!m) return null;
  const h = Number(m[1] ?? 0);
  const min = Number(m[2] ?? 0);
  const s = Number(m[3] ?? 0);
  return h * 3600 + min * 60 + s;
}

export async function verifyDemoVideo(
  input: VideoVerifyInput,
  fetchOpts: SafeFetchOptions = {}
): Promise<DeliverableCheck> {
  const checkedAt = new Date().toISOString();
  const maxSec = input.maxDurationSeconds ?? 180;
  const ytId = extractYouTubeVideoId(input.videoUrl);

  if (!ytId) {
    // Non-YouTube public HTTPS check (Loom, Drive, etc.)
    try {
      const res = await safeExternalFetch(input.videoUrl, { ...fetchOpts, method: "GET" });
      return {
        id: "video",
        name: "Demonstration Video",
        category: "video",
        mandatory: true,
        status: res.ok ? "warning" : "failed",
        score: res.ok ? 12 : 0,
        maxScore: 20,
        url: input.videoUrl,
        checkedAt,
        findings: res.ok
          ? [
              `Public HTTPS video link reachable (HTTP ${res.status}).`,
              `Duration was NOT retrieved (non-YouTube host); verify manually that video is <= ${maxSec}s.`,
            ]
          : [`Video link returned HTTP ${res.status}.`],
        evidence: {
          httpStatus: res.status,
          durationVerified: false,
          durationSeconds: null,
        },
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Video link check failed.";
      return {
        id: "video",
        name: "Demonstration Video",
        category: "video",
        mandatory: true,
        status: msg.toLowerCase().includes("blocked") ? "blocked" : "failed",
        score: 0,
        maxScore: 20,
        url: input.videoUrl,
        checkedAt,
        findings: [msg],
        evidence: { error: msg, durationVerified: false },
      };
    }
  }

  // YouTube oEmbed check
  try {
    const oembedUrl = `https://www.youtube.com/oembed?url=${encodeURIComponent(
      `https://www.youtube.com/watch?v=${ytId}`
    )}&format=json`;
    const oeRes = await safeExternalFetch(oembedUrl, fetchOpts);

    if (!oeRes.ok) {
      return {
        id: "video",
        name: "Demonstration Video",
        category: "video",
        mandatory: true,
        status: "failed",
        score: 0,
        maxScore: 20,
        url: input.videoUrl,
        checkedAt,
        findings: [`YouTube video ${ytId} is unavailable or private (oEmbed HTTP ${oeRes.status}).`],
        evidence: { youtubeId: ytId, oembedStatus: oeRes.status, durationVerified: false },
      };
    }

    const oeData = JSON.parse(oeRes.bodyText) as { title?: string; author_name?: string };
    const findings: string[] = [
      `YouTube video "${oeData.title ?? ytId}" by ${oeData.author_name ?? "unknown"} is publicly available.`,
    ];

    let durationSeconds: number | null = null;
    let durationVerified = false;
    let score = 15;
    let status: DeliverableCheck["status"] = "warning";

    // Optional YouTube Data API v3 duration check if key is configured
    if (process.env.YOUTUBE_API_KEY) {
      try {
        const ytApiUrl = `https://www.googleapis.com/youtube/v3/videos?part=contentDetails&id=${encodeURIComponent(
          ytId
        )}&key=${encodeURIComponent(process.env.YOUTUBE_API_KEY)}`;
        const apiRes = await safeExternalFetch(ytApiUrl, fetchOpts);
        if (apiRes.ok) {
          const apiData = JSON.parse(apiRes.bodyText) as {
            items?: Array<{ contentDetails?: { duration?: string } }>;
          };
          const isoDur = apiData.items?.[0]?.contentDetails?.duration;
          if (isoDur) {
            durationSeconds = parseIso8601DurationSeconds(isoDur);
            if (durationSeconds !== null) {
              durationVerified = true;
              if (durationSeconds <= maxSec) {
                score = 20;
                status = "verified";
                findings.push(`Duration verified via YouTube Data API: ${durationSeconds}s (within ${maxSec}s limit).`);
              } else {
                score = 5;
                status = "failed";
                findings.push(
                  `Duration verified via YouTube Data API: ${durationSeconds}s EXCEEDS ${maxSec}s limit.`
                );
              }
            }
          }
        }
      } catch {
        // Fall through to honest unverified duration notice
      }
    }

    if (!durationVerified) {
      findings.push(
        `Duration NOT retrieved (YOUTUBE_API_KEY not configured). Confirm manually that runtime <= ${maxSec}s.`
      );
    }

    return {
      id: "video",
      name: "Demonstration Video",
      category: "video",
      mandatory: true,
      status,
      score,
      maxScore: 20,
      url: input.videoUrl,
      checkedAt,
      findings,
      evidence: {
        youtubeId: ytId,
        title: oeData.title ?? null,
        author: oeData.author_name ?? null,
        durationVerified,
        durationSeconds,
        maxDurationSeconds: maxSec,
      },
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "YouTube verification error.";
    return {
      id: "video",
      name: "Demonstration Video",
      category: "video",
      mandatory: true,
      status: "failed",
      score: 0,
      maxScore: 20,
      url: input.videoUrl,
      checkedAt,
      findings: [msg],
      evidence: { error: msg, durationVerified: false },
    };
  }
}
