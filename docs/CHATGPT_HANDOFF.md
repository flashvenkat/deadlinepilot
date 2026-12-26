# CHATGPT HANDOFF — DEADLINEPILOT (COSMICRAFT LABS AI AGENT HACKATHON 2026)

- **Project:** DeadlinePilot — Autonomous Submission Readiness Agent
- **Team:** `doomsday` (Majjari Venkata Rushendra Sagar & Murimuri Vishal)
- **Competition:** Cosmicraft Labs AI Agent Hackathon 2026 (Unstop ID `1852831`, Round `1740065`)
- **Deadline:** December 27, 2026, 8:00 PM IST
- **Public GitHub:** `https://github.com/flashvenkat/deadlinepilot`
- **Live Vercel URL:** `https://deadlinepilot-henna.vercel.app`
- **LLM Verification:** Verified locally with `ollama` (`qwen2.5-coder:7b-instruct-q4_K_M`) executing structured requirement extraction, dynamic tool selection, live GitHub/HTTPS/deadline probes, and readiness scoring (`executionMode: "live-llm"`). Public Vercel deployment runs **Deterministic Planner + Live External Tools** (`₹0`, zero exposed keys) and labels this transparently.
- **Test & Security Status:** `tsc --noEmit` (`0` errors), `eslint .` (`0` errors), `vitest run` (`22/22` passed), `playwright test` (`1/1` passed, `0` console errors, `0` mobile overflow), `next build` (passed), live Vercel smoke test (`200` on `/api/health` & `/api/agent/verify`).
- **Remaining Gates:** Upload `docs/demo/DeadlinePilot_Demo.mp4` to YouTube (`< 3 min`), join mandatory Discord (`https://discord.gg/dnpPP2x2Fn`), and obtain final participant approval before clicking Submit on Unstop.
