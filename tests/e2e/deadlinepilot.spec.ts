import { expect, test } from "@playwright/test";

test("DeadlinePilot E2E: security guard, audit workflow, approval gate, and mobile responsiveness", async ({
  page,
}) => {
  const consoleErrors: string[] = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(msg.text());
  });

  await page.goto("/");
  await expect(page.getByRole("heading", { name: "DeadlinePilot" })).toBeVisible();
  await expect(page.getByTestId("deadline-countdown")).toBeVisible();

  // Run Security Test (SSRF + Prompt Injection) preset
  await page.getByRole("button", { name: /Security Test/i }).click();
  await page.getByTestId("run-audit-btn").click();

  await expect(page.getByTestId("injection-alert")).toBeVisible({ timeout: 15000 });
  await expect(page.getByTestId("deliverable-deployment")).toContainText("BLOCKED");

  // Test Human Approval Gate
  await expect(page.getByTestId("approval-status")).toHaveText("pending");
  await page.getByTestId("approve-btn").click();
  await expect(page.getByTestId("approval-status")).toHaveText("approved");

  // Mobile viewport responsiveness check (390x844)
  await page.setViewportSize({ width: 390, height: 844 });
  const hasHorizontalOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth
  );
  expect(hasHorizontalOverflow).toBe(false);
  expect(consoleErrors).toEqual([]);
});
