# Evaluation & Baseline Comparison — DeadlinePilot

## Test Suite Coverage (`tests/`)

- **Unit Security Tests (`tests/unit/security.test.ts`):** Private/metadata IP blocking, non-HTTPS/localhost rejection, DNS-rebinding SSRF blocking, unsafe redirect blocking, prompt-injection detection, and rate-limiter enforcement.
- **Unit Tool Tests (`tests/unit/tools.test.ts`):** Public GitHub repo + README + MIT license, 404 repo, private repo, missing README, GitHub HTTP 429, live deployment + `/api/health` follow-up, HTTP 503 deployment, honest unverified YouTube duration when `YOUTUBE_API_KEY` is unset, YouTube duration limit violation (`250s > 180s`), expired deadline & timezone conversion.
- **Integration & Baseline Tests (`tests/integration/agent-and-baseline.test.ts`):** Failure-to-recovery re-verification loop, network timeout resilience, end-to-end SSRF + prompt-injection blocking, and comparison against a non-agentic static checklist baseline.
- **End-to-End Browser Tests (`tests/e2e/deadlinepilot.spec.ts`):** Playwright Chromium verification of live UI, security scenario, human approval gate, mobile responsiveness (`390×844`), and zero console errors.

## Agent vs. Non-Agentic Checklist Baseline

| Criterion | Static Checklist Baseline | DeadlinePilot Agent |
| :--- | :--- | :--- |
| **Broken / 404 / Private Links** | Reports `100%` if URL strings are non-empty (`0` blind spots caught) | Detects `404`, `private: true`, `503`, and missing READMEs via live APIs |
| **SSRF / Prompt Injection** | Unchecked | Blocked pre-request with DNS & redirect validation + flagged |
| **Action Prioritization** | None | Ranked by mandatory status + deadline urgency |
