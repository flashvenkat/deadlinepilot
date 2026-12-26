import crypto from "node:crypto";
import {
  CompetitionInput,
  DeliverableCheck,
  ReadinessReport,
  ToolTraceStep,
} from "../types";
import { detectPromptInjection, SafeFetchOptions, sanitizeUntrustedText } from "../security";
import { detectAuthorizedProvider, extractRequirements } from "./llm-provider";
import { verifyGitHubRepository } from "../tools/github-tool";
import { verifyDeployment } from "../tools/deployment-tool";
import { verifyDemoVideo } from "../tools/video-tool";
import { analyzeDeadlineAndPlan } from "../tools/deadline-tool";
import { buildReadinessReport } from "../tools/report-tool";

const MAX_AGENT_STEPS = 8;

export async function runDeadlinePilotAgent(
  rawInput: CompetitionInput,
  fetchOpts: SafeFetchOptions = {}
): Promise<ReadinessReport> {
  const startedAt = Date.now();
  const runId = `dp-${crypto.randomUUID().slice(0, 8)}`;

  const input: CompetitionInput = {
    ...rawInput,
    competitionName: sanitizeUntrustedText(rawInput.competitionName, 160),
    requirementsText: sanitizeUntrustedText(rawInput.requirementsText, 3500),
    githubUrl: rawInput.githubUrl?.trim() || undefined,
    deploymentUrl: rawInput.deploymentUrl?.trim() || undefined,
    videoUrl: rawInput.videoUrl?.trim() || undefined,
    teamName: rawInput.teamName ? sanitizeUntrustedText(rawInput.teamName, 80) : undefined,
  };

  const promptInjectionFlags = detectPromptInjection(
    `${rawInput.competitionName}\n${rawInput.requirementsText}`
  );

  const providerConfig = await detectAuthorizedProvider(input.preferredMode ?? "auto");
  const { requirements, selectedTools, usedProvider, modelName } = await extractRequirements(
    input.requirementsText,
    providerConfig,
    input.maxVideoSeconds ?? 180,
    fetchOpts.fetchImpl
  );

  const executionMode = usedProvider === "deterministic" ? "deterministic" : "live-llm";
  const trace: ToolTraceStep[] = [];
  const deliverables: DeliverableCheck[] = [];
  let stepCounter = 0;

  const pushTrace = (entry: Omit<ToolTraceStep, "step" | "timestamp">) => {
    if (stepCounter >= MAX_AGENT_STEPS) return;
    stepCounter += 1;
    trace.push({
      ...entry,
      step: stepCounter,
      timestamp: new Date().toISOString(),
    });
  };

  // Step 1: GitHub Verification (if selected/required or URL provided)
  const needsGithub =
    selectedTools.includes("github_verify") ||
    requirements.some((r) => r.category === "github") ||
    Boolean(input.githubUrl);
  if (needsGithub) {
    const t0 = Date.now();
    if (!input.githubUrl) {
      const missingGh: DeliverableCheck = {
        id: "github",
        name: "Public GitHub Repository",
        category: "github",
        mandatory: true,
        status: "missing",
        score: 0,
        maxScore: 30,
        checkedAt: new Date().toISOString(),
        findings: ["No GitHub repository URL was provided."],
        evidence: {},
      };
      deliverables.push(missingGh);
      pushTrace({
        tool: "github_verify",
        reason: "Mandatory GitHub deliverable detected in requirements, but URL is missing.",
        args: { githubUrl: null },
        status: "skipped",
        durationMs: Date.now() - t0,
        summary: "Marked Public GitHub Repository as MISSING.",
      });
    } else {
      const gh = await verifyGitHubRepository({ githubUrl: input.githubUrl }, fetchOpts);
      deliverables.push(gh);
      pushTrace({
        tool: "github_verify",
        reason: "Verify public accessibility, README, license, and default branch via GitHub API.",
        args: { githubUrl: input.githubUrl },
        status: gh.status === "failed" || gh.status === "blocked" ? "failed" : "success",
        durationMs: Date.now() - t0,
        summary: gh.findings[0] ?? "GitHub check completed.",
      });
    }
  }

  // Step 2: Live Deployment Verification + bounded conditional health follow-up
  const needsDeploy =
    selectedTools.includes("deployment_verify") ||
    requirements.some((r) => r.category === "deployment") ||
    Boolean(input.deploymentUrl);
  if (needsDeploy) {
    const t0 = Date.now();
    if (!input.deploymentUrl) {
      deliverables.push({
        id: "deployment",
        name: "Live Public Deployment",
        category: "deployment",
        mandatory: true,
        status: "missing",
        score: 0,
        maxScore: 30,
        checkedAt: new Date().toISOString(),
        findings: ["No live deployment URL was provided."],
        evidence: {},
      });
      pushTrace({
        tool: "deployment_verify",
        reason: "Mandatory live deployment detected, but URL is missing.",
        args: { deploymentUrl: null },
        status: "skipped",
        durationMs: Date.now() - t0,
        summary: "Marked Live Public Deployment as MISSING.",
      });
    } else {
      const dep = await verifyDeployment(
        { deploymentUrl: input.deploymentUrl, checkHealthEndpoint: true },
        fetchOpts
      );
      deliverables.push(dep);
      pushTrace({
        tool: "deployment_verify",
        reason: "Verify public HTTPS status, redirect safety, response latency, and health endpoint.",
        args: { deploymentUrl: input.deploymentUrl, checkHealthEndpoint: true },
        status: dep.status === "failed" || dep.status === "blocked" ? "failed" : "success",
        durationMs: Date.now() - t0,
        summary: dep.findings[0] ?? "Deployment check completed.",
      });
    }
  }

  // Step 3: Demonstration Video Verification
  const needsVideo =
    selectedTools.includes("video_verify") ||
    requirements.some((r) => r.category === "video") ||
    Boolean(input.videoUrl);
  if (needsVideo) {
    const t0 = Date.now();
    if (!input.videoUrl) {
      deliverables.push({
        id: "video",
        name: "Demonstration Video",
        category: "video",
        mandatory: true,
        status: "missing",
        score: 0,
        maxScore: 20,
        checkedAt: new Date().toISOString(),
        findings: ["No demonstration video URL was provided."],
        evidence: {},
      });
      pushTrace({
        tool: "video_verify",
        reason: "Mandatory demo video detected, but URL is missing.",
        args: { videoUrl: null },
        status: "skipped",
        durationMs: Date.now() - t0,
        summary: "Marked Demonstration Video as MISSING.",
      });
    } else {
      const vid = await verifyDemoVideo(
        { videoUrl: input.videoUrl, maxDurationSeconds: input.maxVideoSeconds ?? 180 },
        fetchOpts
      );
      deliverables.push(vid);
      pushTrace({
        tool: "video_verify",
        reason: "Verify public video availability and duration limits where API metadata is available.",
        args: { videoUrl: input.videoUrl, maxDurationSeconds: input.maxVideoSeconds ?? 180 },
        status: vid.status === "failed" || vid.status === "blocked" ? "failed" : "success",
        durationMs: Date.now() - t0,
        summary: vid.findings[0] ?? "Video check completed.",
      });
    }
  }

  // Step 4: Deadline & Eligibility Check
  const tPlan = Date.now();
  const deadlineAnalysis = analyzeDeadlineAndPlan(
    input.deadlineIso,
    input.timezone || "Asia/Kolkata",
    deliverables
  );
  deliverables.push({
    id: "deadline",
    name: "Deadline & Submission Window",
    category: "deadline",
    mandatory: true,
    status: deadlineAnalysis.isExpired ? "failed" : "verified",
    score: deadlineAnalysis.isExpired ? 0 : 20,
    maxScore: 20,
    checkedAt: new Date().toISOString(),
    findings: [deadlineAnalysis.reasoning],
    evidence: {
      deadlineUtc: deadlineAnalysis.deadlineUtc,
      deadlineLocal: deadlineAnalysis.deadlineLocal,
      remainingMinutes: deadlineAnalysis.remainingMinutes,
      urgencyLevel: deadlineAnalysis.urgencyLevel,
    },
  });
  pushTrace({
    tool: "deadline_plan",
    reason: "Convert deadline to target timezone, compute urgency, and prioritize corrective actions.",
    args: { deadlineIso: input.deadlineIso, timezone: input.timezone || "Asia/Kolkata" },
    status: deadlineAnalysis.isExpired ? "failed" : "success",
    durationMs: Date.now() - tPlan,
    summary: deadlineAnalysis.reasoning,
  });

  // Step 5: Report Synthesis
  const tRep = Date.now();
  pushTrace({
    tool: "readiness_report",
    reason: "Synthesize evidence-backed readiness score, corrective actions, and human approval gate.",
    args: { deliverableCount: deliverables.length },
    status: "success",
    durationMs: Date.now() - tRep,
    summary: "Generated final readiness report with human-approval boundary.",
  });

  return buildReadinessReport({
    runId,
    input,
    executionMode,
    provider: usedProvider,
    modelName,
    extractedRequirements: requirements,
    deliverables,
    deadlineAnalysis,
    trace,
    promptInjectionFlags,
    totalDurationMs: Date.now() - startedAt,
  });
}

/**
 * Non-agentic checklist baseline used in evaluation benchmarks:
 * only checks whether URL strings are non-empty, without external API verification.
 */
export function runNonAgenticChecklistBaseline(input: CompetitionInput): {
  readinessScore: number;
  blindSpotsDetected: number;
} {
  const checks = [
    Boolean(input.githubUrl?.trim()),
    Boolean(input.deploymentUrl?.trim()),
    Boolean(input.videoUrl?.trim()),
    Boolean(input.deadlineIso?.trim()),
  ];
  const passed = checks.filter(Boolean).length;
  return {
    readinessScore: Math.round((passed / checks.length) * 100),
    blindSpotsDetected: 0, // Static checklist never detects broken/private/expired links
  };
}
