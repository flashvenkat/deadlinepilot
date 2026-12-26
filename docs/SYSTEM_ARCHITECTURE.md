# System Architecture — DeadlinePilot

## Overview

DeadlinePilot is a Next.js 15 + TypeScript full-stack application with server-side AI orchestration, SSRF-hardened external verification tools, and a responsive client dashboard.

```mermaid
flowchart TD
    UI["DashboardClient (React 19 + Tailwind v4)"] -->|POST /api/agent/verify| API["API Route + Zod + Rate Limiter"]
    API --> Guard["Security Layer (SSRF + DNS + Redirect + Injection)"]
    API --> Orch["Bounded Agent Orchestrator (Max 8 Steps)"]
    Orch -->|Key/Ollama Set| LLM["Live LLM Planner (OpenAI / Gemini / Groq / Ollama)"]
    Orch -->|Zero-Key Public Demo| Det["Deterministic Planner"]
    Orch --> Tools["5 Verification Tools"]
    Tools --> T1["github_verify (GitHub REST API)"]
    Tools --> T2["deployment_verify (HTTPS + /api/health)"]
    Tools --> T3["video_verify (YouTube oEmbed / Data API)"]
    Tools --> T4["deadline_plan (Intl Timezone Math)"]
    Tools --> T5["readiness_report (Scoring + Approval Gate)"]
```

## Key Design Decisions

1. **Zero Secret Exposure:** All AI provider keys (`OPENAI_API_KEY`, `GEMINI_API_KEY`, `GROQ_API_KEY`, `GITHUB_TOKEN`, `YOUTUBE_API_KEY`) and local Ollama endpoints remain strictly server-side.
2. **Honest Mode Separation:** Public deployments without paid keys run **Deterministic Planner + Live External Tools** and label this explicitly, while local/keyed deployments run **Live LLM Planner + Live External Tools**.
3. **Human-in-the-Loop Safety:** External submission actions always generate a `pending` approval request and never auto-submit to Unstop or mutate GitHub repositories.
