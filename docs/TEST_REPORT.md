# Test Report — DeadlinePilot

## Automated Verification Summary
- **TypeScript (`npm run typecheck`):** `0` errors.
- **ESLint (`npm run lint`):** `0` errors, `0` warnings.
- **Vitest (`npm test`):** `3` test files, `22/22` tests passed (`security.test.ts`: 6, `tools.test.ts`: 10, `agent-and-baseline.test.ts`: 6).
- **Next.js Production Build (`npm run build`):** Compiled cleanly (`/` static, `/api/agent/verify` & `/api/health` dynamic).
- **Playwright E2E (`npx playwright test`):** `1/1` Chromium E2E passed (`0` console errors, `0` horizontal overflow at `390×844` mobile).
- **Dependency Audit (`npm audit --omit=dev`):** Documented in [SECURITY_AUDIT.md](./SECURITY_AUDIT.md) (no unmitigated exploitable vulnerabilities).
