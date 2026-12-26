# DeadlinePilot — Autonomous Submission Readiness Agent

> **Never miss a deadline. Never submit incomplete work.**  
> Built for **Cosmicraft Labs AI Agent Hackathon 2026** (Open Innovation) by **Team `doomsday`** (Majjari Venkata Rushendra Sagar & Murimuri Vishal).

DeadlinePilot is a tool-using submission readiness agent that autonomously parses hackathon requirements, verifies external deliverables (**GitHub repositories**, **live HTTPS deployments**, **demo videos**, and **timezone-aware deadlines**), detects silent submission blockers (404s, private repos, missing READMEs, expired cutoffs), prioritizes corrective actions, and enforces a **human-approval boundary** before external submission.

---

## Architecture

```mermaid
flowchart LR
    U["Competition Workspace UI<br/>(Next.js + Tailwind)"] -->|POST /api/agent/verify| API["Rate-Limited API Route<br/>(Zod Validation)"]
    API --> SEC["Prompt-Injection & SSRF Guard<br/>(DNS + Redirect + IP Filter)"]
    API --> ORCH["Bounded Agent Orchestrator<br/>(Max 8 Steps)"]
    ORCH -->|Authorized Key Present| LLM["Live LLM Planner<br/>(OpenAI / Gemini / Groq / Ollama)"]
    ORCH -->|No Key / Public Demo| DET["Deterministic Planner<br/>(Transparent Fallback)"]
    ORCH --> T1["github_verify<br/>(GitHub REST API)"]
    ORCH --> T2["deployment_verify<br/>(HTTPS + /api/health)"]
    ORCH --> T3["video_verify<br/>(YouTube oEmbed / Data API)"]
    ORCH --> T4["deadline_plan<br/>(Timezone + Urgency)"]
    ORCH --> T5["readiness_report<br/>(Score + Human Approval Gate)"]
```

---

## Execution Modes (Transparent Behavior)

- **Live LLM Planner + Live External Tools:** Activated when `OPENAI_API_KEY`, `GEMINI_API_KEY`, `GROQ_API_KEY`, or `OLLAMA_BASE_URL` is configured on the server.
- **Deterministic Planner + Live External Tools:** Used automatically when no LLM key is configured (e.g., zero-cost public judge demo) or when selected. Still runs **real live external HTTP/API probes** and clearly badges itself in the UI and exported reports.

---

## Quick Local Setup

```bash
npm ci
cp .env.example .env.local   # Optional; runs Deterministic + Live Tools at ₹0 without keys
npm run dev                  # Open http://localhost:3000
```

## Verification Commands

```bash
npm run typecheck
npm run lint
npm test
npm run build
npx playwright test
```

See [docs/SECURITY.md](docs/SECURITY.md), [docs/EVALUATION.md](docs/EVALUATION.md), and [docs/DEMO_VIDEO_GUIDE.md](docs/DEMO_VIDEO_GUIDE.md) for security controls, benchmark results against a non-agentic checklist baseline, and demonstration instructions.

---

## Known Limitations

- **YouTube Duration Verification:** YouTube oEmbed verifies public availability and title without an API key, but does **not** return video duration. Exact duration enforcement requires `YOUTUBE_API_KEY` on the server; otherwise DeadlinePilot explicitly marks duration as unverified (`durationVerified: false`).
- **Unauthenticated GitHub Rate Limits:** Without `GITHUB_TOKEN`, GitHub's unauthenticated REST API allows 60 requests/hour per IP.
- **Human-in-the-Loop Boundary:** DeadlinePilot never auto-submits to Unstop or modifies GitHub repositories; users must approve and paste verified links manually.

---

## Team Contributions & AI Disclosure

- **Majjari Venkata Rushendra Sagar:** System architecture, agent orchestrator, SSRF/security guardrails, GitHub/deployment/video tools, evaluation suite, and deployment.
- **Murimuri Vishal:** Competition requirements analysis, UX workflow validation, scenario testing, and submission verification.
- **AI Assistance Disclosure:** Built with Google Antigravity coding assistance for TypeScript scaffolding, test generation, and documentation; all builds, unit/integration tests, and Playwright E2E checks were executed and verified locally.
