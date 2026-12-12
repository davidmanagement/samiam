import { expect, test, type Page } from "@playwright/test";

const password = "a-strong-test-password";
const uniqueEmail = (tag: string) => "e2e-" + tag + "-" + Date.now() + "-" + Math.floor(Math.random() * 1e6) + "@example.com";

const SPEECH_STUB = `
  window.__spoken = [];
  window.SpeechSynthesisUtterance = function (text) { this.text = text; this.pitch = 1; this.rate = 1; this.lang = ""; this.voice = null; this.onend = null; this.onerror = null; };
  Object.defineProperty(window, "speechSynthesis", { configurable: true, value: {
    speak: function (u) { window.__spoken.push({ text: u.text, pitch: u.pitch, rate: u.rate, lang: u.lang }); setTimeout(function () { if (u.onend) u.onend(); }, 30); },
    cancel: function () {},
    getVoices: function () { return [{ name: "Test Voice", lang: "en-US" }]; },
  } });
`;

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

const next = (page: Page) => page.getByRole("button", { name: "Continue" }).click();
// Real users click the visible label (the radio input itself is visually hidden for tiles and pills).
const choose = (page: Page, name: string | RegExp) =>
  page.locator("label").filter({ has: page.getByRole("radio", { name }) }).click();
const BACKGROUND = "Kept the light at Gull Point for thirty years and still talks to the sea like an old friend.";

async function expectNoHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(1);
}

/** Fastest valid path through the wizard. Ends on the new character's page. */
async function createQuickly(page: Page, name: string) {
  await page.goto("/characters/new");
  await page.getByLabel("Name", { exact: true }).fill(name);
  await next(page);
  await next(page); // look
  await next(page); // voice
  await next(page); // personality
  await page.getByLabel("Background story").fill(BACKGROUND);
  await next(page);
  await next(page); // behavior
  await page.getByLabel(/I confirm this is a fictional AI character/).check();
  await page.getByRole("button", { name: "Create character" }).click();
  await expect(page).toHaveURL(/\/characters\/[0-9a-f-]{36}$/);
  await expect(page.getByTestId("character-name")).toHaveText(name);
}

test("create a character through every wizard step, then see it on its page and the dashboard", async ({ page }) => {
  await page.addInitScript(SPEECH_STUB);
  await signUp(page, "wizard");
  await page.goto("/characters/new");
  await expect(page.getByRole("heading", { level: 1, name: "Create a character" })).toBeVisible();
  const preview = page.getByTestId("wizard-preview");
  await expect(preview).toContainText("Your character");
  await expect(preview).toContainText("AI character");

  // 1. Name: required, with a friendly error
  await next(page);
  await expect(page.getByTestId("error-name")).toContainText("name");
  await page.getByLabel("Name", { exact: true }).fill("Mara Quill");
  await page.getByLabel("Tagline").fill("Retired lighthouse keeper");
  await expect(preview).toContainText("Mara Quill");
  await next(page);

  // 2. Look
  await expect(page.getByRole("heading", { level: 2, name: "Choose a look" })).toBeFocused();
  const before = await preview.locator("img").getAttribute("src");
  await choose(page, /^Aurora/);
  await choose(page, "Ocean");
  await choose(page, "Dark");
  expect(await preview.locator("img").getAttribute("src")).not.toBe(before);
  await expectNoHorizontalOverflow(page);
  await next(page);

  // 3. Voice: preview speaks with the preset's settings, then pick another voice
  await page.getByRole("button", { name: "Preview Warm Storyteller" }).click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { __spoken: unknown[] }).__spoken.length)).toBe(1);
  const spoken = await page.evaluate(() => (window as unknown as { __spoken: { text: string; pitch: number; rate: number }[] }).__spoken[0]);
  expect(spoken.text).toContain("Mara Quill");
  expect(spoken.text).toContain("AI character");
  expect(spoken.pitch).toBe(0.9);
  await choose(page, /Steady Mentor/);
  await next(page);

  // 4. Personality: preset, then a custom tweak
  await choose(page, /The Storyteller/);
  await expect(page.getByTestId("derived-traits")).toContainText("Imaginative");
  await page.getByLabel("Humor").fill("95");
  await expect(page.getByText(/Custom: you've fine-tuned/)).toBeVisible();
  await expect(page.getByTestId("derived-traits")).toContainText("Playful");
  await next(page);

  // 5. Story: needs a real background
  await page.getByLabel("Background story").fill("Too short");
  await next(page);
  await expect(page.getByTestId("error-background")).toContainText("at least");
  await page.getByLabel("Background story").fill(BACKGROUND);
  await next(page);

  // 6. Behavior
  await choose(page, "Poetic");
  await choose(page, /^Formal/);
  await page.getByLabel(/Boundaries/).fill("Never give medical diagnoses.");
  await page.getByLabel(/Topics to avoid/).fill("Politics");
  await page.getByLabel(/Topics to avoid/).press("Enter");
  await page.getByRole("button", { name: "+ Religion" }).click();
  await expect(page.getByTestId("avoid-topics")).toContainText("Politics");
  await expect(page.getByTestId("avoid-topics")).toContainText("Religion");
  await page.getByRole("button", { name: "Remove Religion" }).click();
  await expect(page.getByTestId("avoid-topics")).not.toContainText("Religion");
  await next(page);

  // 7. Review: must confirm the character is fictional
  await expect(page.getByRole("heading", { level: 2, name: "Review and save" })).toBeVisible();
  await page.getByRole("button", { name: "Create character" }).click();
  await expect(page.getByTestId("error-fictionalConfirmed")).toContainText("fictional");
  await page.getByLabel(/I confirm this is a fictional AI character/).check();
  await page.getByRole("button", { name: "Create character" }).click();

  await expect(page).toHaveURL(/\/characters\/[0-9a-f-]{36}$/);
  await expect(page.getByTestId("character-name")).toHaveText("Mara Quill");
  await expect(page.getByText("AI character").first()).toBeVisible();
  await expect(page.getByText("Retired lighthouse keeper")).toBeVisible();
  await expect(page.getByText(BACKGROUND)).toBeVisible();
  await expect(page.getByText("Steady Mentor")).toBeVisible();
  await expect(page.getByText("Never give medical diagnoses.")).toBeVisible();
  await expect(page.getByText("Politics")).toBeVisible();
  await expect(page.getByText("Playful").first()).toBeVisible();
  await expectNoHorizontalOverflow(page);

  await page.goto("/dashboard");
  const cards = page.getByTestId("character-card");
  await expect(cards).toHaveCount(1);
  await expect(cards.first()).toContainText("Mara Quill");
  await expect(cards.first()).toContainText("AI character");
  await expectNoHorizontalOverflow(page);
});

test("edit a character through the wizard, then delete it from its page", async ({ page }) => {
  await signUp(page, "edit");
  await createQuickly(page, "Orin Ash");

  await page.getByRole("link", { name: "Edit" }).click();
  await expect(page).toHaveURL(/\/edit$/);
  await expect(page.getByRole("heading", { level: 1, name: "Edit character" })).toBeVisible();
  await expect(page.getByLabel("Name", { exact: true })).toHaveValue("Orin Ash");
  await page.getByLabel("Name", { exact: true }).fill("Orin Ash the Elder");
  await next(page);
  await next(page); // look
  await choose(page, /Bold Narrator/);
  await next(page);
  await next(page); // personality
  await expect(page.getByLabel("Background story")).toHaveValue(BACKGROUND);
  await page.getByLabel("Background story").fill(BACKGROUND + " Now he narrates stories for visitors.");
  await next(page);
  await next(page); // behavior
  await expect(page.getByLabel(/I confirm this is a fictional AI character/)).toBeChecked();
  await page.getByRole("button", { name: "Save changes" }).click();

  await expect(page).toHaveURL(/\/characters\/[0-9a-f-]{36}$/);
  await expect(page.getByTestId("character-name")).toHaveText("Orin Ash the Elder");
  await expect(page.getByText("Bold Narrator")).toBeVisible();
  await expect(page.getByText(/Now he narrates stories/)).toBeVisible();

  await page.getByRole("button", { name: "Delete Orin Ash the Elder" }).click();
  await page.getByRole("button", { name: "Keep" }).click();
  await expect(page.getByTestId("character-name")).toBeVisible();
  await page.getByRole("button", { name: "Delete Orin Ash the Elder" }).click();
  await page.getByRole("button", { name: "Yes, delete" }).click();
  await expect(page).toHaveURL(/\/dashboard\?deleted=1$/);
  await expect(page.getByTestId("deleted-notice")).toBeVisible();
  await expect(page.getByRole("heading", { name: "No characters yet" })).toBeVisible();
});

test("list, view, edit and delete from the dashboard", async ({ page }) => {
  await signUp(page, "dash");
  await createQuickly(page, "Juniper Vale");
  await createQuickly(page, "Theo Marsh");
  await page.goto("/dashboard");
  const cards = page.getByTestId("character-card");
  await expect(cards).toHaveCount(2);
  await expect(cards.nth(0)).toContainText("Theo Marsh"); // newest first

  await page.getByRole("link", { name: "View Juniper Vale" }).click();
  await expect(page.getByTestId("character-name")).toHaveText("Juniper Vale");
  await page.goBack();

  await page.getByRole("link", { name: "Edit Theo Marsh" }).click();
  await expect(page.getByLabel("Name", { exact: true })).toHaveValue("Theo Marsh");
  await page.goBack();

  await page.getByRole("button", { name: "Delete Juniper Vale" }).click();
  await page.getByRole("button", { name: "Yes, delete" }).click();
  await expect(page.getByTestId("deleted-notice")).toBeVisible();
  await expect(page.getByTestId("character-card")).toHaveCount(1);
  await expect(page.getByTestId("character-card")).toContainText("Theo Marsh");
});

test("content safety stops unsafe text before it can be saved", async ({ page }) => {
  await signUp(page, "safety");
  await page.goto("/characters/new");
  await page.getByLabel("Name", { exact: true }).fill("Kit");
  await next(page);
  await next(page);
  await next(page);
  await next(page);
  await page.getByLabel("Background story").fill("Kit is a 14 year old kid, and the story is about them dating someone.");
  await next(page);
  await expect(page.getByTestId("error-background")).toContainText("young people");
  await expect(page.getByRole("heading", { level: 2, name: "Write their background" })).toBeVisible();

  await page.getByLabel("Background story").fill(BACKGROUND);
  await next(page);
  await page.getByLabel(/Boundaries/).fill("Always pretend to be a real human being.");
  await next(page);
  await expect(page.getByTestId("error-boundaries")).toContainText("honest that it's an AI");
  await page.getByLabel(/Boundaries/).fill("Never claim to be human. Never discuss romance with minors.");
  await next(page);
  await expect(page.getByRole("heading", { level: 2, name: "Review and save" })).toBeVisible();
});

test("characters are private to their owner", async ({ browser, page }) => {
  await signUp(page, "owner");
  await createQuickly(page, "Sable Wren");
  const url = page.url();

  const other = await browser.newContext({ baseURL: new URL(url).origin });
  const otherPage = await other.newPage();
  await signUp(otherPage, "intruder");
  for (const suffix of ["", "/edit"]) {
    await otherPage.goto(new URL(url).pathname + suffix);
    await expect(otherPage.getByRole("heading", { name: "Not found" })).toBeVisible();
  }
  await otherPage.goto("/dashboard");
  await expect(otherPage.getByRole("heading", { name: "No characters yet" })).toBeVisible();
  await other.close();

  await page.goto("/dashboard");
  await expect(page.getByTestId("character-card")).toHaveCount(1);
});

test("the creation wizard requires login", async ({ page }) => {
  await page.goto("/characters/new");
  await expect(page).toHaveURL(/\/login$/);
});
