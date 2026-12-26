import { DeliverableCheck } from "../types";
import { safeExternalFetch, SafeFetchOptions } from "../security";

export interface DeploymentVerifyInput {
  deploymentUrl: string;
  checkHealthEndpoint?: boolean;
}

export async function verifyDeployment(
  input: DeploymentVerifyInput,
  fetchOpts: SafeFetchOptions = {}
): Promise<DeliverableCheck> {
  const checkedAt = new Date().toISOString();

  try {
    const res = await safeExternalFetch(input.deploymentUrl, {
      ...fetchOpts,
      method: "GET",
      headers: {
        "User-Agent": "DeadlinePilot-Readiness-Agent/1.0",
        Accept: "text/html,application/json;q=0.9,*/*;q=0.8",
      },
    });

    const titleMatch = res.bodyText.match(/<title[^>]*>([^<]{1,120})<\/title>/i);
    const pageTitle = titleMatch ? titleMatch[1].trim() : null;
    const isHtmlOrJson = res.bodyText.trim().length > 0;

    let healthStatus: number | null = null;
    let healthCheckedUrl: string | null = null;

    if (input.checkHealthEndpoint && res.ok) {
      try {
        const healthUrl = new URL("/api/health", res.finalUrl).toString();
        healthCheckedUrl = healthUrl;
        const hRes = await safeExternalFetch(healthUrl, {
          ...fetchOpts,
          method: "GET",
          timeoutMs: 4000,
        });
        healthStatus = hRes.status;
      } catch {
        healthStatus = null;
      }
    }

    const findings: string[] = [];
    let score = 0;

    if (res.ok && isHtmlOrJson) {
      score = 25;
      findings.push(`Live HTTPS endpoint responded HTTP ${res.status} in ${res.elapsedMs} ms.`);
      if (pageTitle) findings.push(`Page title verified: "${pageTitle}".`);
      if (res.redirectChain.length > 0) {
        findings.push(`Followed ${res.redirectChain.length} safe HTTPS redirect(s).`);
      }
      if (healthStatus !== null) {
        if (healthStatus >= 200 && healthStatus < 300) {
          score += 5;
          findings.push(`Health endpoint (${healthCheckedUrl}) returned HTTP ${healthStatus}.`);
        } else {
          findings.push(`Optional health endpoint returned HTTP ${healthStatus}.`);
        }
      } else {
        score += 5; // Public page up without requiring /api/health
      }
    } else {
      findings.push(`Deployment returned HTTP ${res.status} (expected 2xx).`);
    }

    return {
      id: "deployment",
      name: "Live Public Deployment",
      category: "deployment",
      mandatory: true,
      status: res.ok && isHtmlOrJson ? "verified" : "failed",
      score,
      maxScore: 30,
      url: input.deploymentUrl,
      checkedAt,
      findings,
      evidence: {
        httpStatus: res.status,
        finalUrl: res.finalUrl,
        redirectChain: res.redirectChain,
        elapsedMs: res.elapsedMs,
        pageTitle,
        healthStatus,
      },
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Deployment verification error.";
    const isBlocked = msg.toLowerCase().includes("blocked") || msg.toLowerCase().includes("https");
    return {
      id: "deployment",
      name: "Live Public Deployment",
      category: "deployment",
      mandatory: true,
      status: isBlocked ? "blocked" : "failed",
      score: 0,
      maxScore: 30,
      url: input.deploymentUrl,
      checkedAt,
      findings: [msg],
      evidence: { error: msg },
    };
  }
}
