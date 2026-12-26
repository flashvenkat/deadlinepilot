import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { checkRateLimit } from "@/lib/rate-limit";
import { runDeadlinePilotAgent } from "@/lib/agent/orchestrator";

const VerifyRequestSchema = z.object({
  competitionName: z.string().min(2).max(160),
  requirementsText: z.string().min(5).max(3500),
  deadlineIso: z.string().min(4).max(64),
  timezone: z.string().min(2).max(64).default("Asia/Kolkata"),
  githubUrl: z.string().max(500).optional().default(""),
  deploymentUrl: z.string().max(500).optional().default(""),
  videoUrl: z.string().max(500).optional().default(""),
  maxVideoSeconds: z.number().int().min(15).max(3600).optional().default(180),
  teamName: z.string().max(80).optional().default(""),
  preferredMode: z.enum(["auto", "deterministic"]).optional().default("auto"),
});

export async function POST(req: NextRequest) {
  const clientIp =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip") ||
    "local";

  const rl = checkRateLimit(clientIp, 20, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Rate limit exceeded. Please wait before running another verification." },
      { status: 429 }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = VerifyRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", issues: parsed.error.flatten().fieldErrors },
      { status: 400 }
    );
  }

  try {
    const report = await runDeadlinePilotAgent(parsed.data);
    return NextResponse.json(report, { status: 200 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Agent execution failed.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
