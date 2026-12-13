import { expect, test, type Page } from "@playwright/test";

const password = "a-strong-test-password";
const uniqueEmail = (tag: string) => "e2e-safety-" + tag + "-" + Date.now() + "-" + Math.floor(Math.random() * 1e6) + "@example.com";
const BACKGROUND = "Kept the light at Gull Point for thirty years and still talks to the sea like an old friend.";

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

async function createAndStartChat(page: Page, name: string) {
  await page.goto("/characters/new");
  await page.getByLabel("Name", { exact: true }).fill(name);
  for (let i = 0; i < 4; i++) await page.getByRole("button", { name: "Continue" }).click();
  await page.getByLabel("Background story").fill(BACKGROUND);
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByLabel(/I confirm this is a fictional AI character/).check();
  await page.getByRole("button", { name: "Create character" }).click();
  await expect(page).toHaveURL(/\/characters\/[0-9a-f-]{36}$/);
  await page.getByRole("button", { name: "Start a conversation" }).click();
  await expect(page).toHaveURL(/\/chat\/[0-9a-f-]{36}$/);
}

test("the Safety page is public, covers crisis handling, minors, AI disclosure and limits, and is linked from the footer", async ({ page }) => {
  await page.goto("/safety");
  await expect(page).toHaveTitle("Safety · SamIAm");
  await expect(page.getByRole("heading", { level: 1, name: "Safety" })).toBeVisible();
  for (const heading of ["You are talking to an AI", "If you may be thinking about hurting yourself", "Adults only (18+)", "How we work to prevent harm"]) {
    await expect(page.getByRole("heading", { level: 2, name: heading })).toBeVisible();
  }
  await expect(page.getByText(/call or text 988/).first()).toBeVisible();
  await expect(page.getByText(/may not be suitable for some minors/).first()).toBeVisible();
  await expect(page.getByText(/at least every three hours/)).toBeVisible();
  await page.goto("/");
  await expect(page.getByRole("navigation", { name: "Footer" }).getByRole("link", { name: "Safety" })).toHaveAttribute("href", "/safety");
  const sitemap = await page.request.get("/sitemap.xml");
  expect(await sitemap.text()).toContain("/safety</loc>");
});

test("chat shows the AI reminder when it opens and again after three hours, plus the minors disclosure", async ({ page }) => {
  await page.clock.install();
  await signUp(page, "reminder");
  await createAndStartChat(page, "Mara");
  const reminder = page.getByTestId("ai-reminder");
  await expect(reminder).toContainText("you're talking with an AI character, not a human");
  await expect(reminder.getByRole("link", { name: "Safety" })).toHaveAttribute("href", "/safety");
  await expect(page.getByTestId("minor-suitability")).toContainText("may not be suitable for some minors");
  await reminder.getByRole("button", { name: "Got it" }).click();
  await expect(reminder).toBeHidden();
  await page.clock.fastForward("01:00:00");
  await expect(reminder).toBeHidden();
  await page.clock.fastForward("02:00:00");
  await expect(reminder).toBeVisible();
});

test("Settings offers pass redemption when it is configured, and rejects a malformed key without calling anyone", async ({ page }) => {
  await signUp(page, "pass");
  await page.goto("/settings");
  const section = page.getByTestId("pass-section");
  await expect(section).toBeVisible();
  await section.getByLabel(/License key/).fill("not a key");
  await section.getByRole("button", { name: "Redeem pass" }).click();
  await expect(section.getByRole("alert")).toContainText("doesn't look like a license key");
  await expect(page.getByTestId("current-plan")).toContainText("Free ($0)");
});
