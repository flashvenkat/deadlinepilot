import { afterEach, describe, expect, it } from "vitest";
import { verifyGitHubRepository } from "@/lib/tools/github-tool";
import { verifyDeployment } from "@/lib/tools/deployment-tool";
import { parseIso8601DurationSeconds, verifyDemoVideo } from "@/lib/tools/video-tool";
import { analyzeDeadlineAndPlan } from "@/lib/tools/deadline-tool";

const publicLookup = async () => [{ address: "93.184.216.34", family: 4 }];

describe("Verification Tools", () => {
  const origYtKey = process.env.YOUTUBE_API_KEY;
  afterEach(() => {
    process.env.YOUTUBE_API_KEY = origYtKey;
  });

  it("verifies a valid public GitHub repository with README and MIT license", async () => {
    const mockFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url.endsWith("/readme")) {
        return new Response(JSON.stringify({ size: 2400 }), { status: 200 });
      }
      if (url.endsWith("/contents/docs")) {
        return new Response(JSON.stringify([]), { status: 200 });
      }
      return new Response(
        JSON.stringify({
          private: false,
          default_branch: "main",
          pushed_at: "2026-12-26T12:00:00Z",
          license: { spdx_id: "MIT" },
        }),
        { status: 200 }
      );
    };

    const res = await verifyGitHubRepository(
      { githubUrl: "https://github.com/flashvenkat/deadlinepilot" },
      { fetchImpl: mockFetch, lookupFn: publicLookup }
    );
    expect(res.status).toBe("verified");
    expect(res.score).toBe(30);
  });

  it("flags missing GitHub repository (404)", async () => {
    const mockFetch: typeof fetch = async () => new Response("Not Found", { status: 404 });
    const res = await verifyGitHubRepository(
      { githubUrl: "https://github.com/flashvenkat/missing-repo" },
      { fetchImpl: mockFetch, lookupFn: publicLookup }
    );
    expect(res.status).toBe("failed");
    expect(res.score).toBe(0);
  });

  it("flags private GitHub repository", async () => {
    const mockFetch: typeof fetch = async () =>
      new Response(JSON.stringify({ private: true }), { status: 200 });
    const res = await verifyGitHubRepository(
      { githubUrl: "https://github.com/flashvenkat/private-repo" },
      { fetchImpl: mockFetch, lookupFn: publicLookup }
    );
    expect(res.status).toBe("failed");
    expect(res.findings[0]).toContain("private");
  });

  it("flags missing README on public repository", async () => {
    const mockFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url.endsWith("/readme")) return new Response("Not Found", { status: 404 });
      if (url.endsWith("/contents/docs")) return new Response("Not Found", { status: 404 });
      return new Response(
        JSON.stringify({ private: false, default_branch: "main", license: { spdx_id: "MIT" } }),
        { status: 200 }
      );
    };
    const res = await verifyGitHubRepository(
      { githubUrl: "https://github.com/flashvenkat/no-readme" },
      { fetchImpl: mockFetch, lookupFn: publicLookup }
    );
    expect(res.status).toBe("failed");
    expect(res.findings.some((f) => f.includes("Missing README.md"))).toBe(true);
  });

  it("handles GitHub API rate limiting (429)", async () => {
    const mockFetch: typeof fetch = async () => new Response("Rate Limit", { status: 429 });
    const res = await verifyGitHubRepository(
      { githubUrl: "https://github.com/flashvenkat/deadlinepilot" },
      { fetchImpl: mockFetch, lookupFn: publicLookup }
    );
    expect(res.status).toBe("blocked");
  });

  it("verifies healthy live deployment and probes /api/health", async () => {
    const mockFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url.endsWith("/api/health")) {
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      }
      return new Response("<html><title>DeadlinePilot</title><body>OK</body></html>", { status: 200 });
    };
    const res = await verifyDeployment(
      { deploymentUrl: "https://deadlinepilot.vercel.app", checkHealthEndpoint: true },
      { fetchImpl: mockFetch, lookupFn: publicLookup }
    );
    expect(res.status).toBe("verified");
    expect(res.score).toBe(30);
    expect(res.evidence.pageTitle).toBe("DeadlinePilot");
  });

  it("flags unavailable deployment (503)", async () => {
    const mockFetch: typeof fetch = async () => new Response("Service Unavailable", { status: 503 });
    const res = await verifyDeployment(
      { deploymentUrl: "https://down.example.com" },
      { fetchImpl: mockFetch, lookupFn: publicLookup }
    );
    expect(res.status).toBe("failed");
    expect(res.score).toBe(0);
  });

  it("does not fabricate video duration when YOUTUBE_API_KEY is unset", async () => {
    delete process.env.YOUTUBE_API_KEY;
    const mockFetch: typeof fetch = async () =>
      new Response(JSON.stringify({ title: "DeadlinePilot Demo", author_name: "doomsday" }), {
        status: 200,
      });
    const res = await verifyDemoVideo(
      { videoUrl: "https://youtu.be/abc123XYZ", maxDurationSeconds: 180 },
      { fetchImpl: mockFetch, lookupFn: publicLookup }
    );
    expect(res.status).toBe("warning");
    expect(res.evidence.durationVerified).toBe(false);
    expect(res.evidence.durationSeconds).toBeNull();
  });

  it("detects video exceeding duration limit when YouTube API key is present", async () => {
    process.env.YOUTUBE_API_KEY = "test-key";
    const mockFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url.includes("oembed")) {
        return new Response(JSON.stringify({ title: "Long Demo", author_name: "team" }), {
          status: 200,
        });
      }
      return new Response(
        JSON.stringify({ items: [{ contentDetails: { duration: "PT4M10S" } }] }),
        { status: 200 }
      );
    };
    const res = await verifyDemoVideo(
      { videoUrl: "https://www.youtube.com/watch?v=abc123XYZ", maxDurationSeconds: 180 },
      { fetchImpl: mockFetch, lookupFn: publicLookup }
    );
    expect(res.status).toBe("failed");
    expect(res.evidence.durationSeconds).toBe(250);
    expect(parseIso8601DurationSeconds("PT2M25S")).toBe(145);
  });

  it("detects expired deadlines and converts timezones accurately", () => {
    const expired = analyzeDeadlineAndPlan(
      "2026-12-26T10:00:00+05:30",
      "America/New_York",
      [],
      new Date("2026-12-26T12:00:00+05:30")
    );
    expect(expired.isExpired).toBe(true);
    expect(expired.urgencyLevel).toBe("expired");
    expect(expired.timezone).toBe("America/New_York");
  });
});
