import { defineConfig, devices } from "@playwright/test";

// Guarantee loopback requests bypass local proxy filters in all environments
delete process.env.HTTP_PROXY;
delete process.env.http_proxy;
delete process.env.HTTPS_PROXY;
delete process.env.https_proxy;
process.env.NO_PROXY = "*";
process.env.no_proxy = "*";

const HOST = process.env.HOST || "127.0.0.1";
const PORT = process.env.PORT || 3005;
const baseURL = `http://${HOST}:${PORT}`;

export default defineConfig({
  timeout: 60000,
  testDir: "./tests",
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: 1,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL,
    trace: "on-first-retry",
    launchOptions: {
      args: ["--proxy-bypass-list=<-loopback>", "--no-sandbox"],
    },
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: {
    command: `bun run dev:webpack -- -H ${HOST} -p ${PORT}`,
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    timeout: 120000,
    stdout: "pipe",
    stderr: "pipe",
    env: {
      PORT: `${PORT}`,
      HOST,
      NO_PROXY: "*",
      no_proxy: "*",
      HTTP_PROXY: "",
      http_proxy: "",
      HTTPS_PROXY: "",
      https_proxy: "",
    },
  },
});
