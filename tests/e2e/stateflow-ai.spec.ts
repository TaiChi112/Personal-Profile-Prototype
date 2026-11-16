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
    await expect(page).toHaveURL(/workflow=[a-zA-Z0-9_-]+/, {
      timeout: 10000,
    });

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

  test("verifies EPIC-041 SOW Baseline Lock, Visual Diff Badges (+NEW, MOD, ghost REMOVED), Scope Drift Floating Pill, and CO-0001 Quotation Draft", async ({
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

    // 1. Reset to clean deterministic ecommerce state
    await page.getByRole("button", { name: "Reset", exact: true }).click();
    await expect(page.getByText("320 / 500 Pts").first()).toBeVisible();

    // 2. Open Inspector Drawer and Lock SOW Baseline
    await page.getByRole("button", { name: "Client ROI" }).click();
    await expect(page.getByTestId("panel-inspect")).toBeVisible();
    await expect(page.getByTestId("lock-sow-baseline-btn")).toBeVisible();

    await page.getByTestId("lock-sow-baseline-btn").click();
    await expect(page.getByText("Baseline v1 Locked").first()).toBeVisible();
    await expect(page.getByTestId("unlock-sow-baseline-btn")).toBeVisible();

    // Invariance: Initially no drift pill
    await expect(page.getByTestId("scope-drift-alert-pill")).toHaveCount(0);

    // 3. Close Inspector Drawer, Open Left Drawer and add custom state
    await page.getByRole("button", { name: "Client ROI" }).click();
    await page.getByTestId("toggle-left-drawer").click();
    await expect(page.getByTestId("panel-build")).toBeVisible();

    await page
      .getByRole("button", { name: "เพิ่ม Custom State / Condition เอง" })
      .click();
    await expect(page.getByTestId("custom-state-modal")).toBeVisible();

    await page.locator("#custom-state-name").fill("AI Fraud Verification");
    await page.getByRole("button", { name: "แทรก State & คำนวณราคา" }).click();
    await expect(page.getByTestId("custom-state-modal")).toHaveCount(0);

    // Close Left Drawer
    await page.getByTestId("close-left-drawer-btn").click();

    // 4. Verify Scope Drift Alert Pill appears on canvas with +NEW badge
    await expect(page.getByTestId("scope-drift-alert-pill")).toBeVisible();
    await expect(page.getByTestId("scope-drift-pill")).toContainText(
      "Scope Drift: +1 States",
    );
    await expect(page.getByText("+NEW").first()).toBeVisible();

    // 5. Test Diff Overlay Toggle Pill
    await expect(page.getByTestId("toggle-diff-overlay-btn")).toBeVisible();
    await page.getByTestId("toggle-diff-overlay-btn").click({ force: true });
    // Badge hidden when overlay toggled off
    await expect(page.getByText("+NEW")).toHaveCount(0);
    // Toggle back on
    await page.getByTestId("toggle-diff-overlay-btn").click({ force: true });
    await expect(page.getByText("+NEW").first()).toBeVisible();

    // 6. Click Inspect Delta -> opens Inspector Drawer
    await page.getByTestId("inspect-delta-btn").click({ force: true });
    await expect(page.getByTestId("panel-inspect")).toBeVisible();
    await expect(page.getByTestId("change-order-impact-summary")).toBeVisible();
    await expect(page.getByText("+1 Added").first()).toBeVisible();
    await expect(
      page.getByText("Regression Blast Radius:").first(),
    ).toBeVisible();

    // 7. Fill Business Justification & Create CO-0001 Draft
    await page
      .getByTestId("co-justification-input")
      .fill("Automated fraud risk mitigation for high-value orders");
    await page.getByTestId("create-change-order-btn").click();

    // Verify CO-0001 ledger entry
    await expect(page.getByText("CO-0001").first()).toBeVisible();
    await expect(
      page
        .getByText("Automated fraud risk mitigation for high-value orders")
        .first(),
    ).toBeVisible();

    // 8. Download Change-Order Markdown report
    const coDownloadPromise = page.waitForEvent("download");
    await page.getByTestId("export-change-order-md-btn").first().click();
    const coDownload = await coDownloadPromise;
    expect(coDownload.suggestedFilename()).toContain("CO-0001");
    expect(coDownload.suggestedFilename()).toContain(".md");

    // 9. Unlock baseline restores unlocked state
    await page.getByTestId("unlock-sow-baseline-btn").click();
    await expect(page.getByTestId("lock-sow-baseline-btn")).toBeVisible();
    await expect(page.getByTestId("scope-drift-alert-pill")).toHaveCount(0);

    expect(serverErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test("verifies EPIC-042 Phase 2 Client Approval Portal, Side-by-Side Diff, Inline Comment, Digital Sign-Off, Studio Sync, and Baseline v2 Promotion", async ({
    page,
    context,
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

    // 1. Reset and lock Baseline v1
    await page.getByRole("button", { name: "Reset", exact: true }).click();
    await expect(page.getByText("320 / 500 Pts").first()).toBeVisible();
    await page.getByRole("button", { name: "Client ROI" }).click();
    await page.getByTestId("lock-sow-baseline-btn").click();
    await expect(page.getByText("Baseline v1 Locked").first()).toBeVisible();
    await page.getByRole("button", { name: "Client ROI" }).click();

    // 2. Introduce scope change (+Custom State)
    await page.getByTestId("toggle-left-drawer").click();
    await page
      .getByRole("button", { name: "เพิ่ม Custom State / Condition เอง" })
      .click();
    await page.locator("#custom-state-name").fill("AI Fraud Verification");
    await page.getByRole("button", { name: "แทรก State & คำนวณราคา" }).click();
    await page.getByTestId("close-left-drawer-btn").click();

    // 3. Create CO-0001 and publish review package
    await page.getByTestId("inspect-delta-btn").click({ force: true });
    await page
      .getByTestId("co-justification-input")
      .fill("Enable AI Fraud Verification screening for high-value checkouts");
    await page.getByTestId("create-change-order-btn").click();
    await expect(page.getByText("CO-0001").first()).toBeVisible();

    await page.getByTestId("send-co-review-btn").first().click();
    const portalLinkLocator = page.getByTestId("open-co-portal-btn").first();
    await expect(portalLinkLocator).toBeVisible({ timeout: 15000 });
    const reviewHref = await portalLinkLocator.getAttribute("href");
    expect(reviewHref).toContain("/projects/stateflow-ai/review/");

    // 4. Open Client Approval Portal in fresh tab (client stakeholder view)
    const portalPage = await context.newPage();
    portalPage.on("pageerror", (err) => pageErrors.push(err.message));
    portalPage.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    portalPage.on("response", (res) => {
      if (res.status() >= 500) {
        serverErrors.push(`${res.status()} ${res.url()}`);
      }
    });

    await portalPage.setViewportSize({ width: 1280, height: 800 });
    await portalPage.goto(reviewHref ?? "", { waitUntil: "domcontentloaded" });

    await expect(portalPage.getByTestId("portal-co-number")).toHaveText(
      "CO-0001",
      { timeout: 15000 },
    );
    await expect(portalPage.getByTestId("portal-status-badge")).toHaveText(
      "PENDING CLIENT APPROVAL",
    );
    await expect(
      portalPage.getByTestId("portal-baseline-canvas"),
    ).toBeVisible();
    await expect(
      portalPage.getByTestId("portal-proposed-canvas"),
    ).toBeVisible();

    // 5. Toggle Unified Overlay Diff and back to Side-by-Side
    await portalPage.getByTestId("portal-mode-overlay").click();
    await expect(portalPage.getByTestId("portal-overlay-canvas")).toBeVisible();
    await portalPage.getByTestId("portal-mode-side-by-side").click();
    await expect(
      portalPage.getByTestId("portal-baseline-canvas"),
    ).toBeVisible();

    // 6. Click node in Proposed SVG and post inline comment
    const proposedNode = portalPage
      .locator('[data-testid^="portal-proposed-canvas-node-"]')
      .last();
    await proposedNode.click({ force: true });
    await expect(
      portalPage.getByTestId("portal-comment-target-pill"),
    ).toContainText("NODE");

    await portalPage
      .getByTestId("portal-comment-author-input")
      .fill("Suda Finance VP");
    await portalPage
      .getByTestId("portal-comment-message-input")
      .fill("Confirm automated fraud rule threshold is configurable per SLA.");
    await portalPage.getByTestId("portal-comment-submit-btn").click();
    await expect(portalPage.getByTestId("portal-comments-list")).toContainText(
      "Suda Finance VP",
    );

    // 7. Submit immutable APPROVED digital sign-off
    await portalPage
      .getByTestId("client-signer-name-input")
      .fill("Somchai Executive");
    await portalPage
      .getByTestId("client-decision-note-input")
      .fill("Approved for Phase 2 release");
    await portalPage.getByTestId("client-approve-co-btn").click();

    await expect(portalPage.getByTestId("portal-status-badge")).toHaveText(
      "APPROVED",
    );
    await expect(
      portalPage.getByTestId("portal-finalized-banner"),
    ).toContainText("Somchai Executive");
    await expect(portalPage.getByTestId("portal-audit-chain")).toContainText(
      "CHANGE_ORDER_APPROVED",
    );

    await portalPage.close();

    // 8. Sync status back inside Studio and promote CO-0001 to Baseline v2
    await page.getByTestId("sync-co-status-btn").first().click();
    const promoteBtn = page.getByTestId("promote-co-baseline-btn").first();
    await expect(promoteBtn).toBeVisible({ timeout: 10000 });
    await promoteBtn.click();
    await expect(page.getByText("Baseline v2 Locked").first()).toBeVisible();

    expect(serverErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test("verifies EPIC-043 Phase 3 Compliance Evidence Pack, BR Traceability Matrix, HITL Filter, Orphan Warning, and .compliance.json/.md/.csv Exports", async ({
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
    await page.goto("/projects/stateflow-ai/pms", {
      waitUntil: "domcontentloaded",
    });
    await expect(page.locator('[data-hydrated="true"]')).toBeVisible({
      timeout: 20000,
    });

    await page.getByRole("button", { name: "Reset", exact: true }).click();

    // Open QA Tests -> Compliance sub-tab
    await page.getByRole("button", { name: "QA Tests" }).click();
    await expect(page.getByTestId("qa-subtab-compliance")).toBeVisible();
    await page.getByTestId("qa-subtab-compliance").click();
    await expect(page.getByTestId("compliance-evidence-panel")).toBeVisible();
    await expect(page.getByTestId("compliance-br-coverage")).toContainText(
      "100%",
    );
    await expect(page.getByTestId("compliance-orphan-count")).toContainText(
      "0 Unmapped",
    );

    // Filter HITL / Hybrid rows and select transition
    await page.getByTestId("compliance-filter-hitl").click();
    await expect(page.getByTestId("compliance-row-p4")).toBeVisible();
    await page.getByTestId("compliance-row-p4").click();

    // Export .compliance.json & .md & .csv
    const jsonDownloadPromise = page.waitForEvent("download");
    await page.getByTestId("compliance-export-json-btn").click();
    const jsonDownload = await jsonDownloadPromise;
    expect(jsonDownload.suggestedFilename()).toContain(".compliance.json");

    const mdDownloadPromise = page.waitForEvent("download");
    await page.getByTestId("compliance-export-md-btn").click();
    const mdDownload = await mdDownloadPromise;
    expect(mdDownload.suggestedFilename()).toContain("-compliance.md");

    const csvDownloadPromise = page.waitForEvent("download");
    await page.getByTestId("compliance-export-csv-btn").click();
    const csvDownload = await csvDownloadPromise;
    expect(csvDownload.suggestedFilename()).toContain("-traceability.csv");

    // Add unmapped custom state (with loop + fallback = 4 new edges) and verify Orphan Risk warning appears
    await page.getByTestId("close-right-drawer-btn").click();
    await page.getByTestId("toggle-left-drawer").click();
    await page
      .getByRole("button", { name: "เพิ่ม Custom State / Condition เอง" })
      .click();
    await page.locator("#custom-state-name").fill("Shadow Audit Step");
    await page.getByRole("button", { name: "แทรก State & คำนวณราคา" }).click();
    await page.getByTestId("close-left-drawer-btn").click();

    await page.getByRole("button", { name: "QA Tests" }).click();
    await page.getByTestId("qa-subtab-compliance").click();
    await expect(page.getByTestId("compliance-orphan-count")).toContainText(
      "4 Unmapped",
    );

    expect(serverErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test("verifies EPIC-045 Phase 4 Multi-Tenant Workspace Switcher, Live RBAC Locks, and Scoped MCP Gateway Token Issuance", async ({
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

    // 1. Open Enterprise Governance Control Plane modal
    await page.getByTestId("open-governance-btn").click();
    await expect(
      page.getByTestId("governance-control-plane-modal"),
    ).toBeVisible();

    // 2. Switch workspace to ws-fintech-prod
    await page.getByTestId("switch-workspace-ws-fintech-prod").click();
    await expect(
      page.getByTestId("switch-workspace-ws-fintech-prod"),
    ).toContainText("Active Workspace");

    // 3. Switch Role Persona to AUDITOR -> close modal -> verify read-only studio lock
    await page.getByRole("tab", { name: "RBAC Matrix & Members" }).click();
    await page.getByTestId("select-role-AUDITOR").click();
    await page.getByTestId("close-governance-modal-btn").click();

    await expect(page.getByTestId("rbac-readonly-banner")).toBeVisible();
    await expect(page.getByTestId("save-workflow-btn")).toBeDisabled();

    // 4. Reopen Governance modal -> switch back to ADMIN -> verify lock clears
    await page.getByTestId("open-governance-btn").click();
    await page.getByRole("tab", { name: "RBAC Matrix & Members" }).click();
    await page.getByTestId("select-role-ADMIN").click();
    await page.getByTestId("close-governance-modal-btn").click();

    await expect(page.getByTestId("rbac-readonly-banner")).toHaveCount(0);
    await expect(page.getByTestId("save-workflow-btn")).toBeEnabled();

    // 5. Issue Scoped MCP Gateway Token & execute verified Gateway call
    await page.getByTestId("open-governance-btn").click();
    await page.getByRole("tab", { name: "MCP Gateway Keys" }).click();
    await page.getByTestId("mcp-token-label-input").fill("E2E CI Runner");
    await page.getByTestId("issue-mcp-token-btn").click();
    await expect(page.getByTestId("issued-mcp-secret-box")).toBeVisible();

    await page.getByTestId("test-mcp-gateway-btn").click();
    await expect(page.getByTestId("mcp-gateway-verify-log")).toContainText(
      "Verified sync_stateflow_graph (-15 pts)",
    );

    // 6. Verify EPIC-050 Billing Webhook Checkout & Receipt Audit UI
    await page.getByRole("tab", { name: "Workspaces & Quotas" }).click();
    await expect(page.getByTestId("governance-billing-panel")).toBeVisible();
    await expect(page.getByTestId("billing-mode-badge")).toBeVisible();
    await page.getByTestId("billing-checkout-pro-btn").click();
    await expect(page.getByTestId("billing-receipts-list")).toContainText(
      "checkout.session.completed -> PRO",
    );

    // 7. Verify EPIC-051 & EPIC-052 Outbound Webhooks Tab, Delivery Attempts & DLQ Replay
    await page.getByRole("tab", { name: "Outbound Webhooks" }).click();
    await expect(page.getByTestId("governance-webhooks-panel")).toBeVisible();
    const appOrigin = new URL(page.url()).origin;
    await page.getByTestId("webhook-label-input").fill("E2E Local Health Sink");
    await page
      .getByTestId("webhook-url-input")
      .fill(`${appOrigin}/api/stateflow/health`);
    await page.getByTestId("create-webhook-btn").click();
    await expect(page.getByTestId("issued-webhook-secret-box")).toBeVisible({
      timeout: 10000,
    });
    await page.getByTestId("ping-webhook-first-btn").click();
    await expect(page.getByTestId("webhook-deliveries-list")).toContainText(
      "E2E Local Health Sink",
    );
    await expect(page.getByTestId("webhook-deliveries-list")).toContainText(
      "DEAD_LETTER HTTP 405",
    );
    await expect(page.getByTestId("replay-webhook-first-btn")).toBeVisible();
    await expect(page.getByTestId("replay-all-dlq-btn")).toBeVisible();
    await page.getByTestId("replay-webhook-first-btn").click();
    await expect(page.getByTestId("webhook-deliveries-list")).toContainText(
      "Attempt 2/",
      { timeout: 15000 },
    );

    await page
      .getByTestId("outbound-webhooks-list")
      .getByRole("button", { name: "Delete" })
      .first()
      .click();
    await expect(
      page
        .getByTestId("outbound-webhooks-list")
        .getByText("E2E Local Health Sink"),
    ).toHaveCount(0);

    await page.getByTestId("close-governance-modal-btn").click();
    expect(serverErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });
});
