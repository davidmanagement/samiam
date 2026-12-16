import { expect, test } from "@playwright/test";

const password = "a-strong-test-password";
const uniqueEmail = (tag: string) => "e2e-" + tag + "-" + Date.now() + "-" + Math.floor(Math.random() * 1e6) + "@example.com";

test("landing page presents the product and its AI-honesty principles", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("worth talking to");
  await expect(page.getByText("Realistic characters. Zero deception.")).toBeVisible();
  await expect(page.getByText("AI character").first()).toBeVisible();
});

test("landing page does not show the founder welcome video, and the video and poster are not served (D-063)", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator('[data-testid="welcome-video"]')).toHaveCount(0);
  await expect(page.locator("video")).toHaveCount(0);
  await expect(page.getByText("Read transcript")).toHaveCount(0);
  await expect(page.getByText("Tap for sound")).toHaveCount(0);
  await expect(page.getByText("AI character").first()).toBeVisible();
  const html = await page.content();
  expect(html).not.toContain("welcome-v2");
  for (const path of ["/welcome-v2.mp4", "/welcome-v2-poster.jpg"]) {
    const res = await page.request.get(path);
    expect(res.status()).toBe(404);
  }
});

test("signed-in users see the homepage without the welcome video and with a dashboard button", async ({ page }) => {
  const email = uniqueEmail("home");
  await page.goto("/signup");
  await page.getByLabel("Display name").fill("Home Visitor");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByLabel(/or older/).check();
  await page.getByLabel(/every SamIAm character is an AI/).check();
  await page.getByRole("button", { name: "Create account" }).click();
  // Post-signup still lands on the dashboard.
  await expect(page).toHaveURL(/\/dashboard$/);

  await page.goto("/");
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("worth talking to");
  await expect(page.locator("video")).toHaveCount(0);
  const dash = page.getByRole("link", { name: "Go to your dashboard" });
  await expect(dash.first()).toBeVisible();
  await expect(page.getByRole("link", { name: "Create your account" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Log in" })).toHaveCount(0);
  await dash.first().click();
  await expect(page).toHaveURL(/\/dashboard$/);

  // Visiting /login while signed in still goes to the dashboard.
  await page.goto("/login");
  await expect(page).toHaveURL(/\/dashboard$/);
});

test("protected pages redirect to login when signed out", async ({ page }) => {
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login$/);
});

test("a new user can register, sign out, log back in and reach the dashboard", async ({ page }) => {
  const email = uniqueEmail("flow");

  await page.goto("/");
  await page.getByRole("link", { name: "Create your account" }).first().click();
  await expect(page).toHaveURL(/\/signup$/);
  await page.getByLabel("Display name").fill("Test Pilot");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByLabel(/or older/).check();
  await page.getByLabel(/every SamIAm character is an AI/).check();
  await page.getByRole("button", { name: "Create account" }).click();

  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByText("Welcome, Test Pilot")).toBeVisible();
  await expect(page.getByRole("heading", { name: "No characters yet" })).toBeVisible();
  await page.getByRole("link", { name: "+ Create character" }).click();
  await expect(page.getByRole("heading", { name: "Create a character" })).toBeVisible();

  await page.getByRole("button", { name: "Sign out" }).first().click();
  await expect(page).toHaveURL(/\/login$/);
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login$/);

  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("wrong-password-123");
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page.locator("form [role=alert]")).toContainText("incorrect");
  await expect(page.getByLabel("Email")).toHaveValue(email);

  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByText("Welcome, Test Pilot")).toBeVisible();
});

test("account settings can update the display name", async ({ page }) => {
  const email = uniqueEmail("settings");
  await page.goto("/signup");
  await page.getByLabel("Display name").fill("Before Name");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByLabel(/or older/).check();
  await page.getByLabel(/every SamIAm character is an AI/).check();
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);

  await page.goto("/settings");
  await expect(page.getByText(email, { exact: true })).toBeVisible();
  await page.getByLabel("Display name").fill("After Name");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.locator("form [role=status]")).toContainText("Saved");
  await page.goto("/dashboard");
  await expect(page.getByText("Welcome, After Name")).toBeVisible();
});

test("duplicate registration is rejected with a clear message", async ({ page }) => {
  const email = uniqueEmail("dup");
  for (let i = 0; i < 2; i++) {
    await page.context().clearCookies();
    await page.goto("/signup");
    await page.getByLabel("Display name").fill("Dup");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill(password);
    await page.getByLabel(/or older/).check();
    await page.getByLabel(/every SamIAm character is an AI/).check();
    await page.getByRole("button", { name: "Create account" }).click();
    if (i === 0) await expect(page).toHaveURL(/\/dashboard$/);
  }
  await expect(page.locator("form [role=alert]")).toContainText("already exists");
});
