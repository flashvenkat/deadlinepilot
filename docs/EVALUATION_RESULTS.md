# Evaluation Results — DeadlinePilot

## 1. Live Local LLM Verification (`qwen2.5-coder:7b-instruct-q4_K_M`)
- **Provider & Model:** `ollama` / `qwen2.5-coder:7b-instruct-q4_K_M` (local loopback `127.0.0.1:11434`, never exposed publicly).
- **Measured Result:** `executionMode = "live-llm"`, extracted `5` structured requirements, selected `["github_verify","deployment_verify","video_verify","deadline_plan"]`, executed live GitHub API (`404` detected in `1172 ms`), live HTTPS deployment (`200` in `1571 ms`), skipped missing video, ran deadline math (`17 ms`), and scored `45%` (`NEEDS_FIXES`).

## 2. Agent vs. Non-Agentic Static Checklist Baseline
Measured on `tests/integration/agent-and-baseline.test.ts` (deceptive broken-link scenario: `404` GitHub repo, `404` deployment, `404` YouTube video):
- **Static Checklist Baseline:** Falsely scored **`100%`** (`4/4` non-empty strings) with **`0` blind spots detected**.
- **DeadlinePilot Agent:** Caught **`3/3` broken external deliverables**, scored **`20%`** (`BLOCKED` — only valid deadline passed), and generated prioritized critical remediation actions.
