import { defineConfig, devices } from "@playwright/test";

// Set PW_CHROME=/path/to/chrome to use an installed Chrome instead of Playwright's download.
const executablePath = process.env.PW_CHROME;
const launchOptions = executablePath ? { executablePath } : {};
// Set PORT when 4173 is taken. scripts/serve.mjs reads the same variable.
const baseURL = `http://localhost:${process.env.PORT ?? 4173}`;

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL,
    trace: "retain-on-failure",
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], launchOptions } },
    { name: "mobile", use: { ...devices["Pixel 7"], launchOptions } },
  ],
  // Serve the build the way Vercel does (headers, CSP, redirects, 404), so tests catch policy problems.
  webServer: {
    command: "npm run build && node scripts/serve.mjs",
    url: baseURL,
    // Never reuse: whatever already answers on this port may be another project.
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
