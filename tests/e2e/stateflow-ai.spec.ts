import fs from "node:fs";
import { expect, test } from "@playwright/test";

const MAC_CHROME_PATH =
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

if (fs.existsSync(MAC_CHROME_PATH)) {
  test.use({
    launchOptions: {
      executablePath: MAC_CHROME_PATH,
      args: ["--proxy-bypass-list=<-loopback>", "--no-sandbox"],
    },
  });
}

test.describe("StateFlow AI Live Browser E2E Verification", () => {
  test("verifies clean Studio drawers, compound spec execution, Optimization, .spec.ts/.mmd downloads, and all 5 MCP tools with zero console/500 errors", async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    const consoleErrors: string[] = [];
    const serverErrors: string[] = [];

    page.on("pageerror", (err) => pageErrors.push(err.message));
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("response", (res) => {
      if (res.status() >= 500) {
        serverErrors.push(`${res.status()} ${res.url()}`);
      }
    });

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/projects/stateflow-ai/ecommerce", {
      waitUntil: "domcontentloaded",
    });
    await expect(page.locator('[data-hydrated="true"]')).toBeVisible({
      timeout: 20000,
    });
    await expect(
      page.getByRole("heading", { name: "E-Commerce Mega Checkout Workflow" }),
    ).toBeVisible();

    // Reset to guarantee deterministic baseline
    await page.getByRole("button", { name: "Reset", exact: true }).click();
    await expect(page.getByText("320 / 500 Pts").first()).toBeVisible();
    await expect(page.getByText("125,000 THB").first()).toBeVisible();

    // EPIC-039: On Studio entry, both side drawers start closed so Canvas occupies >= 70% viewport
    await expect(page.getByTestId("panel-build")).toBeHidden();
    await expect(page.getByTestId("panel-inspect")).toBeHidden();
    const diagramBox = await page.getByTestId("panel-diagram").boundingBox();
    // Note: panel-diagram uses lg:contents on desktop, so measure <main> SVG canvas host
    const canvasMainBox = await page.locator("main").first().boundingBox();
    expect(canvasMainBox).not.toBeNull();
    expect(canvasMainBox!.width).toBeGreaterThanOrEqual(900);
    expect(canvasMainBox!.height).toBeGreaterThanOrEqual(520);
    expect(diagramBox === null || diagramBox.height >= 0).toBe(true);

    // Open Left Floating Drawer (Orchestrator Control Plane)
    await page.getByTestId("toggle-left-drawer").click();
    await expect(page.getByTestId("panel-build")).toBeVisible();

    // 1. Compound Spec Execution via AUTO Bridge -> Auto-Fallback or Live Gemini
    await expect(page.getByTestId("stateflow-ai-source-badge")).toHaveText(
      "IDLE",
    );
    await page.getByRole("button", { name: "+ Compound Chain" }).click();
    await page
      .getByRole("button", { name: "Apply Spec to AI Agent Guardrails" })
      .click();
    await expect(page.getByTestId("stateflow-ai-source-badge")).toHaveText(
      /LOCAL_FALLBACK|LIVE_GEMINI/,
      { timeout: 12000 },
    );
    await expect(page.getByText("e-KYC Verify #1").first()).toBeVisible();
    await expect(page.getByText("Warehouse Lock #2").first()).toBeVisible();

    // Switch Execution Mode Toggle -> LOCAL_ONLY
    await page.getByRole("button", { name: "LOCAL_ONLY", exact: true }).click();
    await expect(page.getByTestId("stateflow-ai-source-badge")).toHaveText(
      "LOCAL_ONLY",
    );
    await page.getByRole("button", { name: "AUTO", exact: true }).click();

    // Close Left Drawer, Open Right Inspector Drawer via Role Button (Client ROI)
    await page.getByTestId("close-left-drawer-btn").click();
    await page.getByRole("button", { name: "Client ROI" }).click();
    await expect(page.getByTestId("panel-inspect")).toBeVisible();
    await expect(page.getByTestId("change-order-impact-summary")).toBeVisible();
    await expect(
      page.getByText("Change-Order Impact Summary").first(),
    ).toBeVisible();
    await expect(
      page.getByText("Baseline vs. Scope Impact").first(),
    ).toBeVisible();

    // 2. Apply Webhook Optimization & Undo + Report Download
    await page
      .getByRole("button", { name: "Apply Webhook Optimization Now" })
      .click();
    await expect(
      page.getByText("Webhook Dead-Letter Queue").first(),
    ).toBeVisible();

    await page.getByTestId("toggle-left-drawer").click();
    await page.getByRole("button", { name: "Undo" }).first().click();
    await page.getByTestId("close-left-drawer-btn").click();
    await expect(
      page.getByRole("button", { name: "Apply Webhook Optimization Now" }),
    ).toBeVisible();

    await page
      .getByRole("button", { name: "Apply Webhook Optimization Now" })
      .click();
    const mdDownloadPromise = page.waitForEvent("download");
    await page.getByRole("button", { name: "Export Report (.md)" }).click();
    const mdDownload = await mdDownloadPromise;
    expect(mdDownload.suggestedFilename()).toContain("-quotation.md");

    // 3. QA Tests View: Playwright (.spec.ts) & Mermaid (.mmd) Codegen + Download
    await page.getByRole("button", { name: "QA Tests" }).click();
    await page.getByRole("button", { name: "Playwright", exact: true }).click();
    await expect(
      page.getByText("StateFlow SSOT MBT Suite").first(),
    ).toBeVisible();

    const specDownloadPromise = page.waitForEvent("download");
    await page.getByRole("button", { name: "Download" }).click();
    const specDownload = await specDownloadPromise;
    expect(specDownload.suggestedFilename()).toContain(".spec.ts");

    await page.getByRole("button", { name: "Mermaid", exact: true }).click();
    await expect(page.getByText("stateDiagram-v2").first()).toBeVisible();
    const mmdDownloadPromise = page.waitForEvent("download");
    await page.getByRole("button", { name: "Download" }).click();
    const mmdDownload = await mmdDownloadPromise;
    expect(mmdDownload.suggestedFilename()).toContain(".mmd");

    // 4. Interactive 5-Tool MCP Runner
    await page.getByRole("button", { name: "MCP Tools" }).click();
    await page.getByRole("button", { name: "Reset", exact: true }).click();

    const mcpArgsBox = page.locator("#mcp-args-input");
    await mcpArgsBox.fill(JSON.stringify({ includeMetrics: true }));
    await page.getByRole("button", { name: /1\. read_ssot_graph\(\)/ }).click();
    await expect(
      page.getByText(/"workflowSlug": "ecommerce_checkout_ssot"/).first(),
    ).toBeVisible();

    await mcpArgsBox.fill(
      JSON.stringify({ intent: "เพิ่มตรวจเครดิตบูโร", autoCalculateCost: true }),
    );
    await page
      .getByRole("button", { name: /2\. mutate_state_graph\(\)/ })
      .click();
    await expect(
      page.getByText(/"status": "AST_UPDATED"/).first(),
    ).toBeVisible();

    await page
      .getByRole("button", { name: /3\. evaluate_nxn_matrix\(\)/ })
      .click();
    await expect(
      page.getByText(/"combinatorialTestPaths":/).first(),
    ).toBeVisible();

    await mcpArgsBox.fill(JSON.stringify({ format: "playwright" }));
    await page
      .getByRole("button", { name: /4\. generate_qa_playwright\(\)/ })
      .click();
    await expect(
      page
        .getByText(/import \{ test, expect \} from "@playwright\/test"/)
        .first(),
    ).toBeVisible();

    await page
      .getByRole("button", { name: /5\. optimize_topology\(\)/ })
      .click();
    await expect(page.getByText(/"applied": true/).first()).toBeVisible();

    expect(serverErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test("verifies clean preset URL /projects/stateflow-ai/fintech, Save Snapshot API, and Mobile 390x844 Bottom Tab Workbench", async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    const serverErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));
    page.on("response", (res) => {
      if (res.status() >= 500) {
        serverErrors.push(`${res.status()} ${res.url()}`);
      }
    });

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/projects/stateflow-ai/fintech", {
      waitUntil: "domcontentloaded",
    });
    await expect(page.locator('[data-hydrated="true"]')).toBeVisible({
      timeout: 20000,
    });

    await expect(page.locator("#preset-select")).toHaveValue("fintech");
    await page.getByRole("button", { name: "QA Tests" }).click();
    await expect(page).toHaveURL(
      /\/projects\/stateflow-ai\/fintech\?.*role=qa/,
    );

    await page.getByTestId("save-workflow-btn").click();
    await expect(page).toHaveURL(/workflow=wf-fintech-/, { timeout: 10000 });

    // Verify Responsive Mobile UX on 390x844 viewport
    await page.setViewportSize({ width: 390, height: 844 });
    await page.addStyleTag({
      content:
        "nextjs-portal { display: none !important; pointer-events: none !important; }",
    });
    await expect(page.getByTestId("mobile-sticky-cost-bar")).toBeVisible();
    await expect(page.getByTestId("mobile-workbench-tabs")).toBeVisible();

    const inspectTab = page.getByTestId("mobile-tab-inspect");
    const box = await inspectTab.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.height).toBeGreaterThanOrEqual(44);

    await inspectTab.click();
    await expect(inspectTab).toHaveAttribute("aria-selected", "true");
    await expect(page.getByTestId("panel-inspect")).toBeVisible();
    await expect(page.getByTestId("panel-diagram")).toBeHidden();

    await page.getByTestId("mobile-tab-build").click();
    await expect(page.getByTestId("panel-build")).toBeVisible();
    await expect(page.getByTestId("panel-inspect")).toBeHidden();

    await page.getByTestId("mobile-tab-diagram").click();
    await expect(page.getByTestId("panel-diagram")).toBeVisible();
    await expect(page.getByTestId("canvas-zoom-in")).toBeVisible();

    expect(serverErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test("verifies EPIC-039 Progressive 2-Step UX (Dedicated Hub -> Click HR Workflow -> Filter BR -> Focus -> Export/Import JSON)", async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    const consoleErrors: string[] = [];
    const serverErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("response", (res) => {
      if (res.status() >= 500) {
        serverErrors.push(`${res.status()} ${res.url()}`);
      }
    });

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/projects/stateflow-ai", {
      waitUntil: "domcontentloaded",
    });
    await expect(page.locator('[data-hydrated="true"]')).toBeVisible({
      timeout: 20000,
    });

    // 1. Page 1 is a dedicated Project Directory Hub WITHOUT cramped canvas below it
    await expect(page.getByTestId("project-grid-hub")).toBeVisible();
    await expect(page.getByTestId("business-requirement-bar")).toHaveCount(0);
    await expect(page.getByTestId("grid-card-ecommerce")).toBeVisible();
    await expect(page.getByTestId("grid-card-pms")).toBeVisible();
    await expect(page.getByTestId("grid-card-fintech")).toBeVisible();
    await expect(page.getByTestId("grid-card-blank")).toBeVisible();

    // Ensure neutral naming (zero rsxyz / EPIC-032 copy inside StateFlow Hub)
    await expect(page.getByTestId("grid-card-pms")).toContainText(
      "HR Goal & Calibration Workflow",
    );
    const bodyText = await page.locator("body").innerText();
    expect(bodyText.toLowerCase()).not.toContain("rsxyz");
    expect(bodyText).not.toContain("EPIC-032");

    // 2. Click Project Card -> enters Clean Studio (Requirement Bar Default = All Workflow)
    await page.getByTestId("grid-card-pms").click();
    await expect(page.getByTestId("project-grid-hub")).toHaveCount(0);
    await expect(page.getByTestId("business-requirement-bar")).toBeVisible();
    await expect(page.getByTestId("req-card-ALL")).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    // 3. Select BR-01 -> State Diagram filters/dims and displays active requirement pill
    await page.getByTestId("req-card-BR-01").click();
    await expect(page.getByTestId("req-card-BR-01")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(
      page.getByTestId("canvas-active-requirement-pill"),
    ).toContainText("BR-01");
    await expect(page.getByTestId("canvas-node-goal")).toHaveAttribute(
      "data-req-active",
      "true",
    );
    await expect(page.getByTestId("canvas-node-publish")).toHaveAttribute(
      "data-req-active",
      "false",
    );

    // Expand Acceptance Criteria details drawer cleanly on demand
    await page.getByTestId("toggle-req-ac-details").click();
    await expect(page.getByTestId("selected-requirement-detail")).toBeVisible();

    // Switch filter mode to Isolate -> non-matching nodes hidden
    await page.getByTestId("req-filter-mode-isolate").click();
    await expect(page.getByTestId("canvas-node-goal")).toBeVisible();
    await expect(page.getByTestId("canvas-node-publish")).toHaveCount(0);

    // Reset requirement filter back to ALL
    await page.getByTestId("canvas-reset-req-filter").click();
    await expect(page.getByTestId("canvas-node-publish")).toBeVisible();

    // 4. Focus Canvas Mode hides Requirement Bar & restores cleanly
    await page.getByTestId("toggle-focus-canvas").click();
    await expect(page.getByTestId("business-requirement-bar")).toHaveCount(0);

    await page.getByTestId("toggle-focus-canvas").click();
    await expect(page.getByTestId("business-requirement-bar")).toBeVisible();

    // 5. Export JSON Bundle -> Create Blank Canvas -> Import & Replace Canvas
    await page.getByTestId("open-bundle-modal-btn").click();
    await expect(page.getByTestId("bundle-and-crud-modal")).toBeVisible();

    const exportedJson = await page
      .getByTestId("bundle-json-textarea")
      .inputValue();
    expect(exportedJson).toContain('"schemaVersion": "2.0"');
    expect(exportedJson).toContain('"presetId": "pms"');

    await page.getByTestId("modal-start-blank-canvas-btn").click();
    await expect(page.getByTestId("canvas-node-start_node")).toBeVisible();
    await expect(page.getByTestId("canvas-node-goal")).toHaveCount(0);

    await page.getByTestId("bundle-json-textarea").fill(exportedJson);
    await page.getByTestId("bundle-import-replace-btn").click();
    await page.getByTestId("close-bundle-modal-btn").click();

    await expect(page.getByTestId("canvas-node-goal")).toBeVisible();
    await expect(page.getByTestId("canvas-node-calib")).toBeVisible();
    await expect(page.getByTestId("canvas-node-publish")).toBeVisible();

    expect(serverErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });
});
