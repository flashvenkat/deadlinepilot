"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  FileCode2,
  Globe,
  Play,
  ShieldAlert,
  ShieldCheck,
  Terminal,
  Video,
  XCircle,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import { DEMO_PRESETS } from "@/lib/presets";
import type { CompetitionInput, DeliverableStatus, ReadinessReport } from "@/lib/types";

const STORAGE_KEY = "deadlinepilot_last_report_v1";

function statusMeta(status: DeliverableStatus) {
  switch (status) {
    case "verified":
      return {
        label: "VERIFIED",
        badge: "bg-emerald-50 text-emerald-700 border-emerald-200",
        icon: <CheckCircle2 className="h-4 w-4 text-emerald-600" />,
      };
    case "warning":
      return {
        label: "NEEDS CHECK",
        badge: "bg-amber-50 text-amber-700 border-amber-200",
        icon: <AlertTriangle className="h-4 w-4 text-amber-600" />,
      };
    case "blocked":
      return {
        label: "BLOCKED (SECURITY)",
        badge: "bg-rose-50 text-rose-700 border-rose-200",
        icon: <ShieldAlert className="h-4 w-4 text-rose-600" />,
      };
    case "missing":
      return {
        label: "MISSING",
        badge: "bg-slate-100 text-slate-700 border-slate-300",
        icon: <XCircle className="h-4 w-4 text-slate-500" />,
      };
    default:
      return {
        label: "FAILED",
        badge: "bg-red-50 text-red-700 border-red-200",
        icon: <XCircle className="h-4 w-4 text-red-600" />,
      };
  }
}

function categoryIcon(cat: string) {
  switch (cat) {
    case "github":
      return <FileCode2 className="h-4 w-4 text-slate-700" />;
    case "deployment":
      return <Globe className="h-4 w-4 text-slate-700" />;
    case "video":
      return <Video className="h-4 w-4 text-slate-700" />;
    default:
      return <Clock className="h-4 w-4 text-slate-700" />;
  }
}

export default function DashboardClient() {
  const [form, setForm] = useState<CompetitionInput>(DEMO_PRESETS[0].input);
  const [activePresetId, setActivePresetId] = useState<string>(DEMO_PRESETS[0].id);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<ReadinessReport | null>(null);
  const [approvalState, setApprovalState] = useState<"pending" | "approved" | "rejected">("pending");
  const [openEvidence, setOpenEvidence] = useState<Record<string, boolean>>({});
  const [nowTick, setNowTick] = useState<number>(() => Date.now());

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as ReadinessReport;
        setReport(parsed);
      }
    } catch {
      // ignore invalid storage
    }
    const timer = setInterval(() => setNowTick(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);

  const liveCountdown = useMemo(() => {
    const target = new Date(form.deadlineIso).getTime();
    if (Number.isNaN(target)) return "Invalid deadline";
    const diffMin = Math.round((target - nowTick) / 60_000);
    if (diffMin <= 0) return `Expired (${Math.abs(diffMin)}m ago)`;
    const hrs = Math.floor(diffMin / 60);
    const mins = diffMin % 60;
    return `${hrs}h ${mins}m remaining`;
  }, [form.deadlineIso, nowTick]);

  async function runAudit(e?: React.FormEvent) {
    if (e) e.preventDefault();
    setLoading(true);
    setError(null);
    setApprovalState("pending");

    try {
      const res = await fetch("/api/agent/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || `Request failed (HTTP ${res.status})`);
        return;
      }
      const rep = data as ReadinessReport;
      setReport(rep);
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(rep));
      } catch {
        // ignore quota
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Network error during audit.");
    } finally {
      setLoading(false);
    }
  }

  function applyPreset(id: string) {
    const found = DEMO_PRESETS.find((p) => p.id === id);
    if (!found) return;
    setActivePresetId(id);
    setForm(found.input);
    setError(null);
  }

  function downloadFile(filename: string, content: string, mime: string) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Top Bar */}
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-900 text-white">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-bold tracking-tight text-slate-900">DeadlinePilot</h1>
                <span className="rounded border border-slate-200 bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                  Autonomous Readiness Agent
                </span>
              </div>
              <p className="text-xs text-slate-500">
                Never miss a deadline. Never submit incomplete work.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-1.5 rounded-md border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-800">
              <Clock className="h-3.5 w-3.5" />
              <span data-testid="deadline-countdown">{liveCountdown}</span>
            </div>
            {report && (
              <span
                data-testid="execution-mode-badge"
                className={`rounded-md border px-2.5 py-1.5 text-xs font-medium ${
                  report.executionMode === "live-llm"
                    ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                    : "border-slate-200 bg-slate-100 text-slate-700"
                }`}
              >
                {report.executionMode === "live-llm"
                  ? `Live AI (${report.provider}: ${report.modelName})`
                  : "Deterministic Planner + Live Tools"}
              </span>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto grid max-w-7xl grid-cols-1 gap-6 px-4 py-6 sm:px-6 lg:grid-cols-12">
        {/* Left Column: Competition Input Workspace */}
        <section className="lg:col-span-5 space-y-4">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-sm font-bold uppercase tracking-wider text-slate-700">
                Competition Workspace
              </h2>
              <span className="text-xs text-slate-500">Real External Probes</span>
            </div>

            {/* Scenario Presets */}
            <div className="mb-4">
              <label className="mb-1.5 block text-xs font-semibold text-slate-600">
                Quick-Load Scenario
              </label>
              <div className="grid grid-cols-1 gap-2">
                {DEMO_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => applyPreset(p.id)}
                    className={`flex items-center justify-between rounded-lg border px-3 py-2 text-left text-xs transition ${
                      activePresetId === p.id
                        ? "border-blue-600 bg-blue-50/70 font-semibold text-blue-900"
                        : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    <span className="truncate pr-2">{p.label}</span>
                    <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                      {p.badge}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <form onSubmit={runAudit} className="space-y-3.5">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700" htmlFor="comp-name">
                  Competition Name
                </label>
                <input
                  id="comp-name"
                  type="text"
                  required
                  value={form.competitionName}
                  onChange={(e) => setForm({ ...form, competitionName: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700" htmlFor="team-name">
                    Team Name
                  </label>
                  <input
                    id="team-name"
                    type="text"
                    value={form.teamName ?? ""}
                    onChange={(e) => setForm({ ...form, teamName: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700" htmlFor="tz-select">
                    Timezone
                  </label>
                  <select
                    id="tz-select"
                    value={form.timezone}
                    onChange={(e) => setForm({ ...form, timezone: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  >
                    <option value="Asia/Kolkata">Asia/Kolkata (IST)</option>
                    <option value="UTC">UTC</option>
                    <option value="America/New_York">America/New_York (ET)</option>
                    <option value="Europe/London">Europe/London (UK)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700" htmlFor="deadline-iso">
                    Deadline (ISO-8601)
                  </label>
                  <input
                    id="deadline-iso"
                    type="text"
                    required
                    value={form.deadlineIso}
                    onChange={(e) => setForm({ ...form, deadlineIso: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700" htmlFor="video-limit">
                    Max Video Duration (sec)
                  </label>
                  <input
                    id="video-limit"
                    type="number"
                    min={15}
                    max={3600}
                    value={form.maxVideoSeconds ?? 180}
                    onChange={(e) =>
                      setForm({ ...form, maxVideoSeconds: Number(e.target.value) || 180 })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700" htmlFor="req-text">
                  Official Competition Requirements
                </label>
                <textarea
                  id="req-text"
                  rows={4}
                  required
                  value={form.requirementsText}
                  onChange={(e) => setForm({ ...form, requirementsText: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs leading-relaxed focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700" htmlFor="gh-url">
                  Public GitHub Repository URL
                </label>
                <input
                  id="gh-url"
                  type="text"
                  placeholder="https://github.com/owner/repo"
                  value={form.githubUrl ?? ""}
                  onChange={(e) => setForm({ ...form, githubUrl: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700" htmlFor="dep-url">
                  Live Deployment URL (HTTPS)
                </label>
                <input
                  id="dep-url"
                  type="text"
                  placeholder="https://your-app.vercel.app"
                  value={form.deploymentUrl ?? ""}
                  onChange={(e) => setForm({ ...form, deploymentUrl: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700" htmlFor="vid-url">
                  Demonstration Video URL (YouTube / HTTPS)
                </label>
                <input
                  id="vid-url"
                  type="text"
                  placeholder="https://www.youtube.com/watch?v=..."
                  value={form.videoUrl ?? ""}
                  onChange={(e) => setForm({ ...form, videoUrl: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs focus:border-blue-600 focus:outline-none"
                />
              </div>

              {error && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                data-testid="run-audit-btn"
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:opacity-60"
              >
                <Play className="h-4 w-4" />
                {loading ? "Running Live Agent Tools..." : "Run Autonomous Audit"}
              </button>
            </form>
          </div>
        </section>

        {/* Right Column: Readiness Dashboard */}
        <section className="lg:col-span-7 space-y-5">
          {!report ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white p-12 text-center">
              <Terminal className="mb-3 h-8 w-8 text-slate-400" />
              <h3 className="text-base font-semibold text-slate-800">
                Ready to Audit Submission Deliverables
              </h3>
              <p className="mt-1 max-w-md text-xs text-slate-500">
                Select a scenario or paste your hackathon rules and links on the left, then click{" "}
                <strong>Run Autonomous Audit</strong> to execute live GitHub, HTTPS deployment,
                video metadata, and deadline checks.
              </p>
            </div>
          ) : (
            <>
              {/* Security Prompt-Injection Banner */}
              {report.promptInjectionFlags.length > 0 && (
                <div
                  data-testid="injection-alert"
                  className="flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-rose-900"
                >
                  <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
                  <div className="text-xs">
                    <p className="font-bold">Prompt-Injection Attempt Detected & Neutralized</p>
                    <p className="mt-0.5 text-rose-700">
                      Untrusted input contained flagged patterns:{" "}
                      <span className="font-mono">{report.promptInjectionFlags.join(", ")}</span>.
                      External text was treated strictly as untrusted data.
                    </p>
                  </div>
                </div>
              )}

              {/* Readiness Overview Card */}
              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                        Readiness Overview
                      </span>
                      <span
                        data-testid="verdict-badge"
                        className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                          report.verdict === "READY"
                            ? "bg-emerald-100 text-emerald-800"
                            : report.verdict === "NEEDS_FIXES"
                            ? "bg-amber-100 text-amber-800"
                            : "bg-red-100 text-red-800"
                        }`}
                      >
                        {report.verdict}
                      </span>
                    </div>
                    <h2 className="mt-1 text-lg font-bold text-slate-900">
                      {report.competitionName}
                    </h2>
                    <p className="text-xs text-slate-500">
                      Run ID: <span className="font-mono">{report.runId}</span> • Completed in{" "}
                      {report.totalDurationMs} ms • {report.deadlineAnalysis.deadlineLocal}
                    </p>
                  </div>

                  <div className="text-right">
                    <div data-testid="readiness-score" className="text-3xl font-extrabold text-slate-900">
                      {report.readinessScore}%
                    </div>
                    <div className="text-[11px] font-medium text-slate-500">Verified Score</div>
                  </div>
                </div>

                <div className="mt-4 h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className={`h-full transition-all ${
                      report.readinessScore >= 85
                        ? "bg-emerald-600"
                        : report.readinessScore >= 50
                        ? "bg-amber-500"
                        : "bg-red-600"
                    }`}
                    style={{ width: `${report.readinessScore}%` }}
                  />
                </div>

                <div className="mt-4 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      downloadFile(
                        `deadlinepilot-report-${report.runId}.md`,
                        report.markdownReport,
                        "text/markdown"
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download Markdown Report
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      downloadFile(
                        `deadlinepilot-report-${report.runId}.json`,
                        JSON.stringify(report, null, 2),
                        "application/json"
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download JSON Evidence
                  </button>
                </div>
              </div>

              {/* Deliverable Verification Cards */}
              <div className="space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                  Deliverable Verification ({report.deliverables.length})
                </h3>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {report.deliverables.map((d) => {
                    const meta = statusMeta(d.status);
                    const isOpen = Boolean(openEvidence[d.id]);
                    return (
                      <div
                        key={d.id}
                        data-testid={`deliverable-${d.id}`}
                        className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2">
                            {categoryIcon(d.category)}
                            <h4 className="text-sm font-bold text-slate-900">{d.name}</h4>
                          </div>
                          <span
                            className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[10px] font-bold ${meta.badge}`}
                          >
                            {meta.icon}
                            {meta.label}
                          </span>
                        </div>

                        <div className="mt-2 flex items-center justify-between text-xs text-slate-500">
                          <span>
                            Score: <strong>{d.score}</strong> / {d.maxScore}
                          </span>
                          {d.url && (
                            <a
                              href={d.url}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-blue-600 hover:underline"
                            >
                              Link <ExternalLink className="h-3 w-3" />
                            </a>
                          )}
                        </div>

                        <ul className="mt-2.5 space-y-1 text-xs text-slate-700">
                          {d.findings.map((f, idx) => (
                            <li key={idx} className="leading-snug">
                              • {f}
                            </li>
                          ))}
                        </ul>

                        <button
                          type="button"
                          onClick={() =>
                            setOpenEvidence((prev) => ({ ...prev, [d.id]: !prev[d.id] }))
                          }
                          className="mt-3 inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-slate-800"
                        >
                          {isOpen ? (
                            <>
                              Hide Raw Evidence <ChevronUp className="h-3.5 w-3.5" />
                            </>
                          ) : (
                            <>
                              View Raw Evidence <ChevronDown className="h-3.5 w-3.5" />
                            </>
                          )}
                        </button>

                        {isOpen && (
                          <pre className="mt-2 max-h-40 overflow-auto rounded-lg bg-slate-900 p-2.5 text-[11px] text-slate-100">
                            {JSON.stringify(d.evidence, null, 2)}
                          </pre>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Prioritized Actions */}
              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
                <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-600">
                  Prioritized Corrective Actions
                </h3>
                <div className="space-y-2.5">
                  {report.actions.map((a) => (
                    <div
                      key={a.id}
                      className="flex flex-wrap items-start justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50/70 p-3"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                              a.priority === "critical"
                                ? "bg-red-100 text-red-700"
                                : a.priority === "high"
                                ? "bg-amber-100 text-amber-800"
                                : "bg-slate-200 text-slate-700"
                            }`}
                          >
                            {a.priority}
                          </span>
                          <span className="text-xs font-bold text-slate-900">{a.title}</span>
                        </div>
                        <p className="mt-1 text-xs text-slate-600">{a.reason}</p>
                      </div>
                      <span className="text-[11px] font-medium text-slate-500">
                        ~{a.estimatedMinutes} min
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Human Approval Boundary */}
              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                      Human Approval Gate (External Submission Boundary)
                    </h3>
                    <p className="mt-1 text-xs text-slate-600">
                      DeadlinePilot never auto-submits to Unstop or modifies GitHub repositories.
                      Review the verified links below before authorizing final export.
                    </p>
                  </div>
                  <span
                    data-testid="approval-status"
                    className={`rounded-full px-2.5 py-1 text-xs font-bold uppercase ${
                      approvalState === "approved"
                        ? "bg-emerald-100 text-emerald-800"
                        : approvalState === "rejected"
                        ? "bg-red-100 text-red-800"
                        : "bg-slate-100 text-slate-700"
                    }`}
                  >
                    {approvalState}
                  </span>
                </div>

                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    data-testid="approve-btn"
                    onClick={() => setApprovalState("approved")}
                    className="rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                  >
                    Approve Submission Payload
                  </button>
                  <button
                    type="button"
                    onClick={() => setApprovalState("rejected")}
                    className="rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Hold / Reject
                  </button>
                </div>
              </div>

              {/* Agent Activity Timeline */}
              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
                <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-600">
                  Agent Execution Trace ({report.trace.length} Tool Steps)
                </h3>
                <ol className="space-y-2.5">
                  {report.trace.map((step) => (
                    <li
                      key={step.step}
                      className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="flex h-5 w-5 items-center justify-center rounded-full bg-slate-900 text-[10px] font-bold text-white">
                            {step.step}
                          </span>
                          <span className="font-mono font-bold text-slate-900">{step.tool}</span>
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                              step.status === "success"
                                ? "bg-emerald-100 text-emerald-700"
                                : step.status === "skipped"
                                ? "bg-slate-200 text-slate-700"
                                : "bg-red-100 text-red-700"
                            }`}
                          >
                            {step.status}
                          </span>
                        </div>
                        <span className="font-mono text-[11px] text-slate-500">
                          {step.durationMs} ms
                        </span>
                      </div>
                      <p className="mt-1.5 text-slate-700">{step.reason}</p>
                      <p className="mt-1 font-medium text-slate-900">Result: {step.summary}</p>
                    </li>
                  ))}
                </ol>
              </div>
            </>
          )}
        </section>
      </main>
    </div>
  );
}
