export type AgentExecutionMode = "live-llm" | "deterministic";

export type ProviderName =
  | "openai"
  | "gemini"
  | "groq"
  | "ollama"
  | "deterministic";

export type ToolName =
  | "github_verify"
  | "deployment_verify"
  | "video_verify"
  | "deadline_plan"
  | "readiness_report";

export type DeliverableStatus =
  | "verified"
  | "warning"
  | "failed"
  | "missing"
  | "blocked";

export type PriorityLevel = "critical" | "high" | "medium" | "low";

export interface CompetitionInput {
  competitionName: string;
  requirementsText: string;
  deadlineIso: string;
  timezone: string;
  githubUrl?: string;
  deploymentUrl?: string;
  videoUrl?: string;
  maxVideoSeconds?: number;
  teamName?: string;
  preferredMode?: "auto" | "deterministic";
}

export interface ExtractedRequirement {
  id: string;
  title: string;
  category: "github" | "deployment" | "video" | "deadline" | "eligibility" | "documentation";
  mandatory: boolean;
  details: string;
}

export interface ToolTraceStep {
  step: number;
  tool: ToolName;
  reason: string;
  args: Record<string, unknown>;
  status: "success" | "failed" | "skipped";
  durationMs: number;
  timestamp: string;
  summary: string;
  isFollowUp?: boolean;
}

export interface DeliverableCheck {
  id: string;
  name: string;
  category: "github" | "deployment" | "video" | "deadline" | "eligibility";
  mandatory: boolean;
  status: DeliverableStatus;
  score: number;
  maxScore: number;
  url?: string;
  checkedAt: string;
  findings: string[];
  evidence: Record<string, unknown>;
}

export interface ActionItem {
  id: string;
  priority: PriorityLevel;
  title: string;
  reason: string;
  estimatedMinutes: number;
  category: DeliverableCheck["category"];
  requiresApproval?: boolean;
}

export interface ApprovalRequest {
  id: string;
  actionType: "submit_to_platform" | "create_github_issue" | "publish_release_note";
  title: string;
  description: string;
  status: "pending" | "approved" | "rejected";
  payloadPreview: Record<string, unknown>;
}

export interface DeadlineAnalysis {
  deadlineUtc: string;
  deadlineLocal: string;
  timezone: string;
  remainingMinutes: number;
  isExpired: boolean;
  urgencyLevel: "expired" | "critical" | "urgent" | "normal";
  recommendedOrder: string[];
  reasoning: string;
}

export interface ReadinessReport {
  runId: string;
  projectName: string;
  competitionName: string;
  generatedAt: string;
  executionMode: AgentExecutionMode;
  provider: ProviderName;
  modelName: string;
  readinessScore: number;
  verdict: "READY" | "NEEDS_FIXES" | "BLOCKED";
  totalDurationMs: number;
  extractedRequirements: ExtractedRequirement[];
  deliverables: DeliverableCheck[];
  deadlineAnalysis: DeadlineAnalysis;
  actions: ActionItem[];
  trace: ToolTraceStep[];
  approvalRequests: ApprovalRequest[];
  promptInjectionFlags: string[];
  markdownReport: string;
}
