import { DeadlineAnalysis, DeliverableCheck } from "../types";

export function analyzeDeadlineAndPlan(
  deadlineIso: string,
  timezone: string,
  deliverables: DeliverableCheck[],
  now = new Date()
): DeadlineAnalysis {
  let target = new Date(deadlineIso);
  if (Number.isNaN(target.getTime())) {
    target = new Date(now.getTime() + 24 * 3600_000);
  }

  let safeTz = "Asia/Kolkata";
  try {
    Intl.DateTimeFormat("en-US", { timeZone: timezone }).format(target);
    safeTz = timezone;
  } catch {
    safeTz = "Asia/Kolkata";
  }

  const deadlineLocal = new Intl.DateTimeFormat("en-IN", {
    timeZone: safeTz,
    dateStyle: "medium",
    timeStyle: "short",
  }).format(target);

  const remainingMs = target.getTime() - now.getTime();
  const remainingMinutes = Math.round(remainingMs / 60_000);
  const isExpired = remainingMs <= 0;

  let urgencyLevel: DeadlineAnalysis["urgencyLevel"] = "normal";
  if (isExpired) urgencyLevel = "expired";
  else if (remainingMinutes <= 360) urgencyLevel = "critical";
  else if (remainingMinutes <= 1440) urgencyLevel = "urgent";

  const failedMandatory = deliverables
    .filter((d) => d.mandatory && (d.status === "failed" || d.status === "missing" || d.status === "blocked"))
    .map((d) => `Fix ${d.name} (${d.status.toUpperCase()})`);

  const warnings = deliverables
    .filter((d) => d.status === "warning")
    .map((d) => `Verify warning on ${d.name}`);

  const recommendedOrder = [
    ...failedMandatory,
    ...warnings,
    "Re-run DeadlinePilot verification to confirm 100% pass",
    "Request human approval and submit links on Unstop before cutoff",
  ];

  const reasoning = isExpired
    ? `Deadline (${deadlineLocal} ${safeTz}) has already passed (${Math.abs(remainingMinutes)} minutes ago). Verify if late submissions are accepted before proceeding.`
    : `${remainingMinutes} minutes remaining until ${deadlineLocal} (${safeTz}). Urgency: ${urgencyLevel.toUpperCase()}. Prioritizing ${failedMandatory.length} failing mandatory deliverable(s) first.`;

  return {
    deadlineUtc: target.toISOString(),
    deadlineLocal: `${deadlineLocal} (${safeTz})`,
    timezone: safeTz,
    remainingMinutes,
    isExpired,
    urgencyLevel,
    recommendedOrder,
    reasoning,
  };
}
