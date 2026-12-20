import { defineConfig } from "@playwright/test";

// E2E_BASE_URL=https://... runs the tests against a deployed site instead of local servers.
const remote = process.env.E2E_BASE_URL;

export default defineConfig({
  testDir: "e2e",
  timeout: 90_000,
  use: {
    baseURL: remote ?? "http://localhost:4173",
    launchOptions: { args: ["--use-gl=angle", "--use-angle=swiftshader"] },
  },
  webServer: remote ? [] : [
    { command: "PORT=2567 pnpm --filter @vb/server start", port: 2567, reuseExistingServer: true },
    { command: "pnpm --filter @vb/client build && pnpm --filter @vb/client preview --port 4173 --strictPort", port: 4173, reuseExistingServer: true, timeout: 120_000 },
  ],
});
