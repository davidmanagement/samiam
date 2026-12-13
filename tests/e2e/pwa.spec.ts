import { expect, test, type Page } from "@playwright/test";

const password = "a-strong-test-password";
const uniqueEmail = (tag: string) => "e2e-pwa-" + tag + "-" + Date.now() + "-" + Math.floor(Math.random() * 1e6) + "@example.com";

async function signUp(page: Page, tag: string) {
  await page.goto("/signup");
  await page.getByLabel("Display name").fill("Tester " + tag);
  await page.getByLabel("Email").fill(uniqueEmail(tag));
  await page.getByLabel("Password").fill(password);
  await page.getByLabel(/or older/).check();
  await page.getByLabel(/every SamIAm character is an AI/).check();
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
}

test("the web app manifest, icons and install metadata are served", async ({ page, request }) => {
  const res = await request.get("/manifest.webmanifest");
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toMatch(/manifest\+json|application\/json/);
  const m = await res.json();
  expect(m).toMatchObject({ name: "SamIAm", short_name: "SamIAm", display: "standalone", start_url: "/", scope: "/", theme_color: "#f6f3ee", background_color: "#f6f3ee" });
  const icons = m.icons as { src: string; sizes: string; purpose?: string }[];
  expect(icons.some((i) => i.sizes === "192x192")).toBe(true);
  expect(icons.some((i) => i.sizes === "512x512" && i.purpose !== "maskable")).toBe(true);
  expect(icons.some((i) => i.sizes === "512x512" && i.purpose === "maskable")).toBe(true);
  for (const i of [...icons.map((x) => x.src), "/icons/apple-touch-icon.png"]) {
    const img = await request.get(i);
    expect(img.status(), i).toBe(200);
    expect(img.headers()["content-type"]).toContain("image/png");
  }
  await page.goto("/");
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute("href", "/manifest.webmanifest");
  await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveAttribute("href", "/icons/apple-touch-icon.png");
  expect(await page.locator('meta[name="apple-mobile-web-app-title"]').getAttribute("content")).toBe("SamIAm");
  expect(
    (await page.locator('meta[name="mobile-web-app-capable"]').count()) + (await page.locator('meta[name="apple-mobile-web-app-capable"]').count()),
  ).toBeGreaterThan(0);
});

test("the service worker is served uncached, registers, and works under the existing security headers", async ({ page, request }) => {
  const sw = await request.get("/sw.js");
  expect(sw.status()).toBe(200);
  expect(sw.headers()["content-type"]).toMatch(/javascript/);
  expect(sw.headers()["cache-control"]).toContain("no-cache");
  expect(sw.headers()["strict-transport-security"]).toContain("max-age=");
  expect(sw.headers()["permissions-policy"]).toContain("camera=()");

  const offline = await request.get("/offline.html");
  expect(offline.status()).toBe(200);

  const errors: string[] = [];
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  await page.goto("/");
  const scope = await page.evaluate(async () => {
    const reg = await navigator.serviceWorker.ready;
    return reg.scope;
  });
  expect(scope).toBe(new URL("/", page.url()).href);
  expect(errors.filter((e) => /Content Security Policy|service worker/i.test(e))).toEqual([]);
  // The page CSP still carries a nonce.
  const home = await request.get("/");
  expect(home.headers()["content-security-policy"]).toContain("'nonce-");
  expect(home.headers()["content-security-policy"]).toContain("worker-src 'self'");
});

test("the service worker never caches pages, signed-in pages, API responses or chat content", async ({ page, context }) => {
  await signUp(page, "cache");
  await page.goto("/chat");
  await page.goto("/settings");
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  // Load pages again while the worker controls them.
  await page.reload();
  await page.goto("/dashboard");
  await page.goto("/chat");
  await page.request.get("/api/account/export");
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
  await page.goto("/settings");

  const cached = await page.evaluate(async () => {
    const out: string[] = [];
    for (const name of await caches.keys()) {
      const cache = await caches.open(name);
      for (const req of await cache.keys()) out.push(new URL(req.url).pathname);
    }
    return out;
  });
  expect(cached.length).toBeGreaterThan(0);
  for (const p of cached) {
    expect(p === "/offline.html" || p === "/favicon.ico" || p.startsWith("/_next/static/") || p.startsWith("/icons/"), "cached: " + p).toBe(true);
  }
  for (const p of ["/dashboard", "/chat", "/settings", "/api/account/export", "/"]) expect(cached).not.toContain(p);
  expect(context.pages()).toHaveLength(1);
});

test("offline navigation shows the offline page, which holds no personal data", async ({ page, context }) => {
  await page.goto("/");
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
  await context.setOffline(true);
  await page.goto("/pricing").catch(() => undefined);
  await expect(page.getByRole("heading", { name: "You're offline" })).toBeVisible();
  await context.setOffline(false);
});

test("the install hint appears on Chrome's install event, can be dismissed, and stays dismissed", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByTestId("install-prompt")).toHaveCount(0);
  await page.evaluate(() => {
    const e = new Event("beforeinstallprompt", { cancelable: true });
    Object.assign(e, { prompt: async () => undefined, userChoice: Promise.resolve({ outcome: "dismissed" }) });
    window.dispatchEvent(e);
  });
  const hint = page.getByTestId("install-prompt");
  await expect(hint).toBeVisible();
  await expect(hint.getByRole("button", { name: "Install", exact: true })).toBeVisible();
  await hint.getByRole("button", { name: "Not now" }).click();
  await expect(hint).toHaveCount(0);
  await page.reload();
  await page.evaluate(() => {
    const e = new Event("beforeinstallprompt", { cancelable: true });
    Object.assign(e, { prompt: async () => undefined, userChoice: Promise.resolve({ outcome: "dismissed" }) });
    window.dispatchEvent(e);
  });
  await page.waitForTimeout(300);
  await expect(page.getByTestId("install-prompt")).toHaveCount(0);
});

test.describe("iOS Safari", () => {
  test.use({
    userAgent:
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
  });
  test("shows the Add to Home Screen instructions", async ({ page }) => {
    await page.goto("/");
    const hint = page.getByTestId("install-prompt");
    await expect(hint).toBeVisible();
    await expect(hint).toContainText("Add to Home Screen");
  });
});
