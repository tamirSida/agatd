import { defineConfig, devices } from "@playwright/test";

const port = Number(process.env.E2E_PORT ?? 4320);
export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  retries: 0,
  use: { baseURL: `http://localhost:${port}`, launchOptions: { executablePath: process.env.CHROMIUM_PATH } },
  projects: [
    { name: "phone", use: { ...devices["Pixel 7"] } },
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 850 } } },
  ],
  webServer: { command: `npx next build && npx next start -p ${port}`, port, env: { E2E: "1" }, timeout: 180_000, reuseExistingServer: true },
});
