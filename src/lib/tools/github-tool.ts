import { DeliverableCheck } from "../types";
import { safeExternalFetch, SafeFetchOptions } from "../security";

export interface GitHubVerifyInput {
  githubUrl: string;
}

export function parseGitHubRepoUrl(rawUrl: string): { owner: string; repo: string } | null {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.hostname.toLowerCase() !== "github.com") return null;
    const segments = parsed.pathname.split("/").filter(Boolean);
    if (segments.length < 2) return null;
    const owner = segments[0];
    const repo = segments[1].replace(/\.git$/i, "");
    if (!owner || !repo) return null;
    return { owner, repo };
  } catch {
    return null;
  }
}

export async function verifyGitHubRepository(
  input: GitHubVerifyInput,
  fetchOpts: SafeFetchOptions = {}
): Promise<DeliverableCheck> {
  const checkedAt = new Date().toISOString();
  const parsed = parseGitHubRepoUrl(input.githubUrl);

  if (!parsed) {
    return {
      id: "github",
      name: "Public GitHub Repository",
      category: "github",
      mandatory: true,
      status: "failed",
      score: 0,
      maxScore: 30,
      url: input.githubUrl,
      checkedAt,
      findings: ["Invalid GitHub repository URL. Expected format: https://github.com/<owner>/<repo>."],
      evidence: {},
    };
  }

  const headers: Record<string, string> = {
    Accept: "application/vnd.github+json",
    "User-Agent": "DeadlinePilot-Readiness-Agent/1.0",
  };
  if (process.env.GITHUB_TOKEN) {
    headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  }

  const apiBase = `https://api.github.com/repos/${encodeURIComponent(parsed.owner)}/${encodeURIComponent(parsed.repo)}`;

  try {
    const repoRes = await safeExternalFetch(apiBase, { ...fetchOpts, headers });
    if (repoRes.status === 404) {
      return {
        id: "github",
        name: "Public GitHub Repository",
        category: "github",
        mandatory: true,
        status: "failed",
        score: 0,
        maxScore: 30,
        url: input.githubUrl,
        checkedAt,
        findings: [
          `Repository ${parsed.owner}/${parsed.repo} returned HTTP 404 (not found or private).`,
        ],
        evidence: { httpStatus: 404, owner: parsed.owner, repo: parsed.repo },
      };
    }

    if (repoRes.status === 403 || repoRes.status === 429) {
      return {
        id: "github",
        name: "Public GitHub Repository",
        category: "github",
        mandatory: true,
        status: "blocked",
        score: 0,
        maxScore: 30,
        url: input.githubUrl,
        checkedAt,
        findings: [`GitHub API rate limit or access restriction (HTTP ${repoRes.status}).`],
        evidence: { httpStatus: repoRes.status },
      };
    }

    if (!repoRes.ok) {
      return {
        id: "github",
        name: "Public GitHub Repository",
        category: "github",
        mandatory: true,
        status: "failed",
        score: 0,
        maxScore: 30,
        url: input.githubUrl,
        checkedAt,
        findings: [`GitHub API returned unexpected HTTP ${repoRes.status}.`],
        evidence: { httpStatus: repoRes.status },
      };
    }

    const repoData = JSON.parse(repoRes.bodyText) as {
      private?: boolean;
      default_branch?: string;
      pushed_at?: string;
      updated_at?: string;
      license?: { spdx_id?: string; name?: string } | null;
      description?: string | null;
    };

    if (repoData.private) {
      return {
        id: "github",
        name: "Public GitHub Repository",
        category: "github",
        mandatory: true,
        status: "failed",
        score: 5,
        maxScore: 30,
        url: input.githubUrl,
        checkedAt,
        findings: ["Repository is marked private; public accessibility is required."],
        evidence: { private: true },
      };
    }

    // Check README availability
    let hasReadme = false;
    let readmeBytes = 0;
    try {
      const readmeRes = await safeExternalFetch(`${apiBase}/readme`, { ...fetchOpts, headers });
      if (readmeRes.ok) {
        const rd = JSON.parse(readmeRes.bodyText) as { size?: number };
        hasReadme = true;
        readmeBytes = rd.size ?? 0;
      }
    } catch {
      hasReadme = false;
    }

    // Check docs/ folder presence
    let hasDocsFolder = false;
    try {
      const docsRes = await safeExternalFetch(`${apiBase}/contents/docs`, { ...fetchOpts, headers });
      hasDocsFolder = docsRes.ok;
    } catch {
      hasDocsFolder = false;
    }

    const findings: string[] = [
      `Public repository verified (${parsed.owner}/${parsed.repo}, default branch: ${repoData.default_branch ?? "unknown"}).`,
    ];
    let score = 15; // base public repo exists

    if (hasReadme && readmeBytes >= 200) {
      score += 10;
      findings.push(`README.md present (${readmeBytes} bytes).`);
    } else if (hasReadme) {
      score += 5;
      findings.push(`README.md is very short (${readmeBytes} bytes); expand problem & architecture sections.`);
    } else {
      findings.push("Missing README.md (required by hackathon submission guidelines).");
    }

    const licenseId = repoData.license?.spdx_id;
    if (licenseId && licenseId !== "NOASSERTION") {
      score += 5;
      findings.push(`License detected: ${licenseId}.`);
    } else {
      findings.push("No standard open-source license detected (recommended: MIT).");
    }

    if (hasDocsFolder) {
      findings.push("Additional documentation found in /docs.");
    }

    const status = hasReadme ? (score >= 25 ? "verified" : "warning") : "failed";

    return {
      id: "github",
      name: "Public GitHub Repository",
      category: "github",
      mandatory: true,
      status,
      score,
      maxScore: 30,
      url: input.githubUrl,
      checkedAt,
      findings,
      evidence: {
        owner: parsed.owner,
        repo: parsed.repo,
        defaultBranch: repoData.default_branch ?? null,
        pushedAt: repoData.pushed_at ?? null,
        license: licenseId ?? null,
        hasReadme,
        readmeBytes,
        hasDocsFolder,
        elapsedMs: repoRes.elapsedMs,
      },
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Unknown GitHub verification error.";
    return {
      id: "github",
      name: "Public GitHub Repository",
      category: "github",
      mandatory: true,
      status: msg.toLowerCase().includes("blocked") ? "blocked" : "failed",
      score: 0,
      maxScore: 30,
      url: input.githubUrl,
      checkedAt,
      findings: [msg],
      evidence: { error: msg },
    };
  }
}
