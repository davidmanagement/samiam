import { expect, test } from "@playwright/test";

test("the Creators page is public, explains the planned consent-first program, and is linked from the footer, sitemap and /investors", async ({ page }) => {
  const res = await page.goto("/creators");
  expect(res?.status()).toBe(200);
  await expect(page).toHaveTitle("Creators · SamIAm");
  await expect(page.getByText(/planned, not live/i).first()).toBeVisible();
  for (const t of [/pause or end it/, /never make a creator/, /Always labeled AI/, /No adult content/, /18 or older/]) await expect(page.getByText(t).first()).toBeVisible();
  await expect(page.getByText(/80%/)).toBeVisible();
  await expect(page.getByText(/subject to the final creator agreement/)).toBeVisible();
  await expect(page.getByText(/No political content/).first()).toBeVisible();
  await expect(page.getByText("Prepared with AI assistance.").last()).toBeVisible();
  // No uploads of likeness, voice or photos.
  expect(await page.locator('input[type="file"]').count()).toBe(0);

  const creator = page.getByTestId("creator-form");
  for (const l of ["Name", "Email", "Main platform", "Handle on that platform", "Approximate audience size", "Content category", "Why do you want to join?"]) {
    await expect(creator.getByLabel(l, { exact: true })).toBeVisible();
  }
  await expect(creator.getByRole("checkbox")).toHaveCount(3);
  const brand = page.getByTestId("brand-form");
  for (const l of ["Company", "Contact name", "Email", "Use case"]) await expect(brand.getByLabel(l, { exact: true })).toBeVisible();

  await page.goto("/");
  await expect(page.getByRole("navigation", { name: "Footer" }).getByRole("link", { name: "Creators" })).toHaveAttribute("href", "/creators");
  expect(await (await page.request.get("/sitemap.xml")).text()).toContain("/creators</loc>");
  await page.goto("/investors");
  await expect(page.locator("main").getByRole("link", { name: "Creators page" })).toHaveAttribute("href", "/creators");
  await page.goto("/privacy");
  await expect(page.getByText(/Creator waitlist and brand interest/)).toBeVisible();
});

test("creator and brand forms save a submission (local store) and reject missing confirmations", async ({ page }) => {
  await page.goto("/creators");
  const creator = page.getByTestId("creator-form");
  await creator.getByLabel("Name", { exact: true }).fill("TEST Creator");
  await creator.getByLabel("Email", { exact: true }).fill("test-creator@example.com");
  await creator.getByLabel("Main platform").selectOption("YouTube");
  await creator.getByLabel("Handle on that platform").fill("@test");
  await creator.getByLabel("Approximate audience size").selectOption("Under 1,000");
  await creator.getByLabel("Content category").selectOption("Education");
  await creator.getByLabel("Why do you want to join?").fill("TEST submission from the browser tests.");
  await creator.getByRole("button", { name: "Join the creator waitlist" }).click();
  // Required checkboxes block submission in the browser.
  await expect(page.getByText(/Your application is on the waitlist/)).toBeHidden();
  for (const box of await creator.getByRole("checkbox").all()) await box.check();
  await creator.getByRole("button", { name: "Join the creator waitlist" }).click();
  await expect(page.getByText(/Your application is on the waitlist/)).toBeVisible();

  const brand = page.getByTestId("brand-form");
  await brand.getByLabel("Company", { exact: true }).fill("TEST Company");
  await brand.getByLabel("Contact name").fill("TEST Contact");
  await brand.getByLabel("Email", { exact: true }).fill("test-brand@example.com");
  await brand.getByLabel("Use case").fill("TEST brand interest from the browser tests.");
  await brand.getByRole("button", { name: "Register brand interest" }).click();
  await expect(page.getByText(/We've recorded your interest/)).toBeVisible();
});
