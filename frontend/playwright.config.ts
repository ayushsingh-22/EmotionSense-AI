import { defineConfig } from "@playwright/test";

const baseURL = "http://localhost:4381";

export default defineConfig({
  testDir: "./e2e",
  workers: 2,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  use: {
    baseURL,
    browserName: "chromium",
    reducedMotion: "reduce",
    launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH },
  },
  projects: [360, 1280].flatMap(width => (["light", "dark"] as const).map(colorScheme => ({
    name: width + "-" + colorScheme,
    use: { viewport: { width, height: 900 }, colorScheme },
  }))),
  webServer: {
    command: "npm run dev -- --hostname localhost --port 4381",
    url: baseURL,
    timeout: 90_000,
    env: {
      NEXT_PUBLIC_FIREBASE_PROJECT_ID: 'demo-mindhaven',
      NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: 'localhost',
      NEXT_PUBLIC_FIREBASE_APP_ID: 'demo',
      NEXT_PUBLIC_FIREBASE_API_KEY: 'demo',
      NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_URL: process.env.NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_URL || 'http://127.0.0.1:9099',
      NEXT_PUBLIC_API_URL: "http://localhost:8788",
      NEXT_TELEMETRY_DISABLED: "1",
    },
  },
});
