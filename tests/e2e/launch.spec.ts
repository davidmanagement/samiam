import { expect, test, type Page } from "@playwright/test";

const password = "a-strong-test-password";
const uniqueEmail = (tag: string) => "e2e-launch-" + tag + "-" + Date.now() + "-" + Math.floor(Math.random() * 1e6) + "@example.com";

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

test("pricing page lists Free, Plus and Pro, with paid plans 'coming soon' until Stripe is configured", async ({ page }) => {
  await page.goto("/pricing");
  await expect(page.getByRole("heading", { name: "Simple, honest pricing" })).toBeVisible();
  await expect(page.getByTestId("plan-free")).toContainText("$0");
  await expect(page.getByTestId("plan-plus")).toContainText("$9.99");
  await expect(page.getByTestId("plan-pro")).toContainText("$24.99");
  await expect(page.getByTestId("payments-soon")).toBeVisible();
  await expect(page.getByRole("button", { name: "Plus: coming soon" })).toBeDisabled();
  await expect(page.getByRole("link", { name: "Start free" })).toHaveAttribute("href", "/signup");
});

test("legal and contact pages load with a last-updated date and footer links", async ({ page }) => {
  for (const [path, heading] of [
    ["/terms", "Terms of Service"],
    ["/privacy", "Privacy Policy"],
  ] as const) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
    await expect(page.getByText(/Last updated December 12, 2026/)).toBeVisible();
    await expect(page.getByText(/18/).first()).toBeVisible();
  }
  await page.goto("/contact");
  await expect(page.getByRole("heading", { level: 1, name: "Contact" })).toBeVisible();
  await expect(page.getByRole("link", { name: "GitHub" })).toBeVisible();
  await page.goto("/");
  const footer = page.getByRole("navigation", { name: "Footer" });
  await expect(footer.getByRole("link", { name: "Privacy" })).toHaveAttribute("href", "/privacy");
  await expect(page.getByRole("link", { name: "Pricing" }).first()).toBeVisible();
});

test("SEO basics: sitemap, robots, Open Graph image and metadata", async ({ page, request }) => {
  const sitemap = await request.get("/sitemap.xml");
  expect(sitemap.ok()).toBe(true);
  expect(await sitemap.text()).toContain("/pricing</loc>");
  const robots = await request.get("/robots.txt");
  expect(await robots.text()).toMatch(/Disallow: \/api\//);
  const og = await request.get("/opengraph-image");
  expect(og.ok()).toBe(true);
  expect(og.headers()["content-type"]).toContain("image/png");
  await page.goto("/pricing");
  await expect(page).toHaveTitle("Pricing · SamIAm");
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute("content", /opengraph-image/);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /\/pricing$/);
});

test("signed-in users see their Free plan and usage; checkout without Stripe goes to 'coming soon'", async ({ page }) => {
  await signUp(page, "plan");
  await expect(page.getByTestId("plan-chip")).toContainText("Free plan");
  await page.goto("/settings");
  await expect(page.getByTestId("current-plan")).toContainText("Free ($0)");
  await expect(page.getByTestId("replies-today")).toContainText("0 of 25");
  await expect(page.getByTestId("plan-free")).toContainText("Your current plan");
  // A hand-made checkout post still can't start a payment while Stripe isn't configured.
  const res = await page.request.post("/api/billing/checkout", { form: { plan: "plus" }, maxRedirects: 0 });
  expect(res.status()).toBe(303);
  expect(res.headers()["location"]).toMatch(/\/pricing\?billing=soon$/);
  await page.goto("/pricing?billing=soon");
  await expect(page.getByRole("status")).toContainText("Paid plans are coming soon");
});

test("the Stripe webhook refuses requests while payments aren't configured", async ({ request }) => {
  const res = await request.post("/api/stripe/webhook", { data: "{}", headers: { "stripe-signature": "t=1,v1=00" } });
  expect(res.status()).toBe(503);
});

test("read-aloud never accepts raw text for the server voice", async ({ page }) => {
  await signUp(page, "tts");
  const res = await page.request.post("/api/tts", { data: { text: "Say exactly what I typed" } });
  // 503 here because tests never configure ElevenLabs; with a key the same body gets 400 (see unit tests).
  expect([400, 503]).toContain(res.status());
  expect(res.headers()["content-type"]).not.toContain("audio");
});
