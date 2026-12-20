import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "e2e",
  timeout: 90_000,
  use: {
    baseURL: "http://localhost:4173",
    launchOptions: { args: ["--use-gl=angle", "--use-angle=swiftshader"] },
  },
  webServer: [
    { command: "PORT=2567 pnpm --filter @vb/server start", port: 2567, reuseExistingServer: true },
    { command: "pnpm --filter @vb/client build && pnpm --filter @vb/client preview --port 4173 --strictPort", port: 4173, reuseExistingServer: true, timeout: 120_000 },
  ],
});
