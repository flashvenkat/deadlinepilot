# Agent Workflow — DeadlinePilot

## Bounded Multi-Step Execution Loop (`MAX_AGENT_STEPS = 8`)

1. **Input Sanitization & Injection Screening:** Strips control bytes, truncates oversized text, and flags prompt-injection patterns (`ignore previous instructions`, `reveal API keys`, `bypass approval`).
2. **LLM Requirement Extraction & Tool Selection:** Extracts structured requirements (`github`, `deployment`, `video`, `deadline`, `eligibility`, `documentation`) and `selected_tools` via `qwen2.5-coder:7b-instruct-q4_K_M` (Ollama), OpenAI, Gemini, or Groq, with deterministic fallback on timeout/malformed output.
3. **External Tool Execution:**
   - `github_verify`: Queries GitHub REST API for repository existence, visibility, default branch, `README.md`, `LICENSE`, and `/docs`.
   - `deployment_verify`: Probes public HTTPS endpoint, validates redirects, measures latency, checks `<title>`, and runs a bounded conditional follow-up on `/api/health` when `2xx`.
   - `video_verify`: Checks YouTube oEmbed availability and (when `YOUTUBE_API_KEY` is configured) verifies exact duration against the competition limit.
4. **Deadline Planning (`deadline_plan`):** Converts ISO deadlines to the target IANA timezone, computes remaining minutes, classifies urgency (`expired`, `critical`, `urgent`, `normal`), and orders corrective actions.
5. **Readiness Report & Human Approval Gate (`readiness_report`):** Computes transparent weighted score (`0–100%`), verdict (`READY`, `NEEDS_FIXES`, `BLOCKED`), and exports Markdown/JSON reports.
