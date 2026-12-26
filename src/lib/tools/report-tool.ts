import {
  ActionItem,
  AgentExecutionMode,
  ApprovalRequest,
  CompetitionInput,
  DeadlineAnalysis,
  DeliverableCheck,
  ExtractedRequirement,
  ProviderName,
  ReadinessReport,
  ToolTraceStep,
} from "../types";

export interface BuildReportArgs {
  runId: string;
  input: CompetitionInput;
  executionMode: AgentExecutionMode;
  provider: ProviderName;
  modelName: string;
  extractedRequirements: ExtractedRequirement[];
  deliverables: DeliverableCheck[];
  deadlineAnalysis: DeadlineAnalysis;
  trace: ToolTraceStep[];
  promptInjectionFlags: string[];
  totalDurationMs: number;
}

export function buildActionsFromDeliverables(
  deliverables: DeliverableCheck[],
  deadlineAnalysis: DeadlineAnalysis
): ActionItem[] {
  const actions: ActionItem[] = [];

  for (const d of deliverables) {
    if (d.status === "failed" || d.status === "missing" || d.status === "blocked") {
      actions.push({
        id: `act-${d.id}`,
        priority: deadlineAnalysis.urgencyLevel === "critical" || d.mandatory ? "critical" : "high",
        title: `Resolve ${d.name} (${d.status.toUpperCase()})`,
        reason: d.findings[0] ?? "Mandatory deliverable did not pass verification.",
        estimatedMinutes: d.category === "video" ? 45 : 20,
        category: d.category,
      });
    } else if (d.status === "warning") {
      actions.push({
        id: `act-${d.id}`,
        priority: "medium",
        title: `Complete check on ${d.name}`,
        reason: d.findings.find((f) => f.includes("NOT") || f.includes("short") || f.includes("license")) ?? d.findings[0] ?? "Needs verification.",
        estimatedMinutes: 15,
        category: d.category,
      });
    }
  }

  actions.push({
    id: "act-human-submit",
    priority: actions.length === 0 ? "high" : "low",
    title: "Human-Approved Final Submission",
    reason: "External competition submission requires explicit human sign-off (never automated).",
    estimatedMinutes: 5,
    category: "eligibility",
    requiresApproval: true,
  });

  return actions;
}

export function buildReadinessReport(args: BuildReportArgs): ReadinessReport {
  const maxTotal = args.deliverables.reduce((acc, d) => acc + d.maxScore, 0) || 100;
  const earnedTotal = args.deliverables.reduce((acc, d) => acc + d.score, 0);
  const readinessScore = Math.max(0, Math.min(100, Math.round((earnedTotal / maxTotal) * 100)));

  const hasMandatoryFailure = args.deliverables.some(
    (d) => d.mandatory && (d.status === "failed" || d.status === "missing" || d.status === "blocked")
  );
  const verdict: ReadinessReport["verdict"] =
    args.deadlineAnalysis.isExpired || hasMandatoryFailure
      ? readinessScore < 40
        ? "BLOCKED"
        : "NEEDS_FIXES"
      : readinessScore >= 85
      ? "READY"
      : "NEEDS_FIXES";

  const actions = buildActionsFromDeliverables(args.deliverables, args.deadlineAnalysis);
  const generatedAt = new Date().toISOString();

  const approvalRequests: ApprovalRequest[] = [
    {
      id: "appr-unstop-submit",
      actionType: "submit_to_platform",
      title: "Authorize External Submission Package",
      description:
        "DeadlinePilot never auto-submits to Unstop or modifies GitHub repositories. Approve to export the verified submission payload for manual entry.",
      status: "pending",
      payloadPreview: {
        competition: args.input.competitionName,
        team: args.input.teamName ?? "Unspecified",
        githubUrl: args.input.githubUrl ?? "MISSING",
        deploymentUrl: args.input.deploymentUrl ?? "MISSING",
        videoUrl: args.input.videoUrl ?? "MISSING",
      },
    },
  ];

  const lines: string[] = [
    `# DeadlinePilot Readiness Report — ${args.input.competitionName}`,
    `- **Generated:** ${generatedAt}`,
    `- **Execution Mode:** ${args.executionMode === "live-llm" ? `Live LLM Planner (${args.provider} / ${args.modelName})` : "Deterministic Planner + Live External Tools"}`,
    `- **Readiness Score:** ${readinessScore}% (**${verdict}**)`,
    `- **Deadline:** ${args.deadlineAnalysis.deadlineLocal} (${args.deadlineAnalysis.remainingMinutes} min remaining)`,
    "",
    "## Deliverable Verification",
    ...args.deliverables.map(
      (d) => `- **${d.name}** [${d.status.toUpperCase()}] (${d.score}/${d.maxScore}): ${d.findings.join(" | ")}`
    ),
    "",
    "## Prioritized Actions",
    ...actions.map((a, i) => `${i + 1}. **[${a.priority.toUpperCase()}]** ${a.title} — ${a.reason}`),
  ];

  return {
    runId: args.runId,
    projectName: "DeadlinePilot",
    competitionName: args.input.competitionName,
    generatedAt,
    executionMode: args.executionMode,
    provider: args.provider,
    modelName: args.modelName,
    readinessScore,
    verdict,
    totalDurationMs: args.totalDurationMs,
    extractedRequirements: args.extractedRequirements,
    deliverables: args.deliverables,
    deadlineAnalysis: args.deadlineAnalysis,
    actions,
    trace: args.trace,
    approvalRequests,
    promptInjectionFlags: args.promptInjectionFlags,
    markdownReport: lines.join("\n"),
  };
}
