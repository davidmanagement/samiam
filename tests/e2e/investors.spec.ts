import { expect, test } from "@playwright/test";

test("the Investors page is public, honest, makes no securities offer, and is linked from the footer and sitemap", async ({ page }) => {
  const res = await page.goto("/investors");
  expect(res?.status()).toBe(200);
  await expect(page).toHaveTitle("Investors · SamIAm");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("SamIAm");
  await expect(page.getByTestId("no-offer")).toContainText("not an offer to sell, or a solicitation of an offer to buy, any securities");
  await expect(page.getByTestId("forward-looking")).toContainText("Forward-looking statements");
  await expect(page.getByText(/pre-revenue and in beta/)).toBeVisible();
  await expect(page.getByText("Prepared with AI assistance.").last()).toBeVisible();

  const table = page.getByTestId("scenario-table");
  for (const v of ["$1.3K", "$289K", "2029", "1–3%", "$5.7K", "$1.71M", "2028", "2–5%"]) await expect(table).toContainText(v);
  await expect(page.getByText(/15–30% chance of hitting the creator-led projection/)).toBeVisible();
  await expect(page.getByText(/\$100M goal is a goal, not a forecast/)).toBeVisible();

  // No funding amounts, valuation, equity terms or ask on the page.
  const text = await page.locator("main").innerText();
  expect(text).not.toMatch(/\$\s?(50|75|100)\s?K|valuation|equity|\bthe ask\b|pre-seed|SAFE\b/i);
  // The deck is not hosted.
  expect(await page.locator('a[href$=".pdf"], a[href$=".pptx"], a[href$=".xlsx"]').count()).toBe(0);

  const form = page.getByTestId("deck-request-form");
  for (const label of ["Name", "Email", /^Firm/, /^Message/]) await expect(form.getByLabel(label)).toBeVisible();
  await expect(page.getByTestId("deck-mailto")).toHaveAttribute("href", /^mailto:Hoss906@proton\.me/);

  await page.goto("/");
  await expect(page.getByRole("navigation", { name: "Footer" }).getByRole("link", { name: "Investors" })).toHaveAttribute("href", "/investors");
  const sitemap = await page.request.get("/sitemap.xml");
  expect(await sitemap.text()).toContain("/investors</loc>");
});
