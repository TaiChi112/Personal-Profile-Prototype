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

test.describe("/projects Unified Directory Verification", () => {
  test("displays newly registered flagship micro-apps on /projects without errors", async ({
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

    await page.goto("/projects", { waitUntil: "domcontentloaded" });
    await expect(page.getByText("StateFlow AI Studio")).toBeVisible({
      timeout: 20000,
    });
    await expect(page.getByText("PMS AI Agent")).toBeVisible();
    await expect(page.getByText("Agentic Testing Simulator")).toBeVisible();
    await expect(page.getByText("AI Bridge Health Observatory")).toBeVisible();

    expect(serverErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });
});
