import { defineConfig, devices } from "@playwright/test";
import os from "node:os";
import path from "node:path";

const PORT = Number(process.env.E2E_PORT ?? 3100);
const dbPath = path.join(os.tmpdir(), "samiam-e2e-" + Date.now() + ".json");

// Runs against a production build ("npm run build" first) using the local dev store,
// so the auth flow is tested without any external service.
export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: false,
  retries: process.env.CI ? 1 : 0,
  reporter: [["list"]],
  use: { baseURL: "http://localhost:" + PORT, trace: "retain-on-failure" },
  projects: [
    { name: "desktop-chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile-chromium", use: { ...devices["Pixel 7"] } },
  ],
  webServer: {
    command: "npm run start -w @samiam/web -- -p " + PORT,
    url: "http://localhost:" + PORT,
    reuseExistingServer: false,
    timeout: 120000,
    env: {
      SAMIAM_BACKEND: "local",
      SAMIAM_LOCAL_DB_PATH: dbPath,
      SAMIAM_INSECURE_COOKIES: "true",
      // No network calls to Have I Been Pwned from tests; IP-based rate limits relaxed so the suite's many sign-ups don't trip them.
      SAMIAM_HIBP: "off",
      SAMIAM_RATE_LIMIT_RELAX: "1000",
      // Always the free stand-in in tests: never call a paid API, even if a key is in the environment.
      AI_PROVIDER: "standin",
      OPENAI_API_KEY: "",
      GEMINI_API_KEY: "",
      SAMIAM_DAILY_MESSAGE_CAP: "50",
      // Never call ElevenLabs from tests.
      ELEVENLABS_API_KEY: "",
      // Turns on the Settings pass-redemption form (a placeholder id; tests never contact Gumroad).
      GUMROAD_FOUNDER_PRODUCT_ID: "E2EPRODUCT123",
    },
  },
});
