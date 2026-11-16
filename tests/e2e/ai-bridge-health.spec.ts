import fs from "node:fs";
import { expect, test } from "@playwright/test";

const MAC_CHROME_PATH =
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

if (fs.existsSync(MAC_CHROME_PATH)) {
  test.use({
    launchOptions: {
      executablePath: MAC_CHROME_PATH,
    },
  });
}

test.describe("AI Bridge Health Observatory E2E", () => {
  test("displays all 8 AI bridge routes, updates live metrics, filters, and resets circuits cleanly", async ({
    page,
    request,
  }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    // Seed real telemetry via stateless API call with PII so dashboard reflects live activity
    const seedRes = await request.post("/api/agentic-testing/intent", {
      data: {
        prompt: "Verify checkout for customer@example.com phone 0812345678",
        currentNodes: [{ id: "node-1", label: "Start" }],
        currentEdges: [],
      },
    });
    expect(seedRes.status()).toBe(200);

    await page.goto("/projects/stateflow-ai");
    await page.getByTestId("nav-ai-bridge-health").click();
    await expect(
      page.getByRole("heading", { name: "AI Bridge Health Observatory" }),
    ).toBeVisible({ timeout: 15000 });
    await expect(page.getByTestId("env-admin-guard-status")).toHaveText(
      /LOCAL_DEV_OPEN|ENFORCED/,
    );
    await expect(page.getByTestId("env-persistence-status")).toHaveText(
      /MEMORY_RING_BUFFER|REDIS_SYNCED|REDIS_FAIL_OPEN/,
    );
    await expect(page.getByTestId("env-archive-status")).toHaveText(
      /ARCHIVE_DISABLED|MEMORY_ARCHIVE|PRISMA_ARCHIVE_SYNCED|PRISMA_FAIL_OPEN/,
    );
    await expect(page.getByTestId("env-alerting-status")).toHaveText(
      /NOOP_LOCAL|ACTIVE/,
    );
    await expect(page.getByTestId("test-alert-btn")).toBeVisible();
    await expect(page.getByTestId("prune-archive-btn")).toBeVisible();
    await expect(page.getByTestId("finops-budget-card")).toBeVisible();
    await expect(page.getByTestId("audit-source-select")).toBeVisible();
    await expect(page.getByTestId("ai-bridge-audit-section")).toBeVisible();
    await expect(page.getByTestId("ai-bridge-audit-section")).not.toContainText(
      "customer@example.com",
    );
    await expect(page.getByTestId("ai-bridge-audit-section")).not.toContainText(
      "0812345678",
    );

    await expect(page.getByTestId("kpi-total-routes")).toHaveText("8");
    await expect(page.getByTestId("route-card-stateflow:intent")).toBeVisible();
    await expect(
      page.getByTestId("route-card-agentic-testing:intent"),
    ).toBeVisible();
    await expect(page.getByTestId("route-card-webhooks:line-ai")).toBeVisible();

    await page.getByRole("button", { name: "CLOSED", exact: true }).click();
    await expect(page.getByTestId("route-card-chat:assistant")).toBeVisible();

    await page.getByRole("button", { name: "ALL", exact: true }).click();
    await page.getByRole("button", { name: "Reset All Circuits" }).click();
    await expect(page.getByTestId("ai-bridge-action-note")).toContainText(
      "RESET_CIRCUIT",
    );

    await page.getByTestId("test-alert-btn").click();
    await expect(page.getByTestId("ai-bridge-action-note")).toContainText(
      "TEST_ALERT",
    );

    await page.getByTestId("prune-archive-btn").click();
    await expect(page.getByTestId("ai-bridge-action-note")).toContainText(
      "PRUNE_ARCHIVE",
    );

    expect(pageErrors).toEqual([]);
  });
});
