import { expect, test, type Page } from "@playwright/test";
import { totpCode } from "../../apps/web/src/lib/server/security/totp";

const alertOf = (page: Page) => page.locator("p[role=alert]");
const PASSWORD = "purple-orbit-kettle-77";
const uniqueEmail = (tag: string) => "sec-" + tag + "-" + Date.now() + "-" + Math.floor(Math.random() * 1e6) + "@example.com";

async function signUp(page: Page, tag: string, password = PASSWORD) {
  const email = uniqueEmail(tag);
  await page.goto("/signup");
  await page.getByLabel("Display name").fill("Sec " + tag);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByLabel("I am 18 or older.").check();
  await page.getByLabel(/I understand every SamIAm character is an AI/).check();
  await page.getByRole("button", { name: "Create account" }).click();
  return email;
}

async function logIn(page: Page, email: string, password: string) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Log in" }).click();
}

test("every page ships strict security headers and a nonce-based CSP that doesn't break the app", async ({ page }) => {
  const violations: string[] = [];
  page.on("console", (m) => {
    if (/content security policy/i.test(m.text())) violations.push(m.text());
  });
  page.on("pageerror", (e) => violations.push(String(e)));
  const res = await page.goto("/");
  const h = res!.headers();
  const csp = h["content-security-policy"];
  expect(csp).toContain("frame-ancestors 'none'");
  expect(csp).toContain("object-src 'none'");
  expect(csp).not.toMatch(/script-src[^;]*unsafe-inline/);
  const nonce = /'nonce-([^']+)'/.exec(csp)?.[1];
  expect(nonce).toBeTruthy();
  expect(h["x-frame-options"]).toBe("DENY");
  expect(h["x-content-type-options"]).toBe("nosniff");
  expect(h["strict-transport-security"]).toContain("max-age=");
  expect(h["referrer-policy"]).toBe("strict-origin-when-cross-origin");
  expect(h["permissions-policy"]).toContain("camera=()");
  expect(h["x-powered-by"]).toBeUndefined();
  // Next.js's own scripts carry the nonce, and the page still hydrates: the install hint (interactive React) appears
  // once the page's client code handles Chrome's install event. (The founder welcome video's button was used before D-063.)
  expect(await page.locator("script[nonce]").count()).toBeGreaterThan(0);
  const installHint = page.getByTestId("install-prompt");
  await expect(installHint).toHaveCount(0);
  await expect(async () => {
    await page.evaluate(() => {
      const e = new Event("beforeinstallprompt", { cancelable: true });
      Object.assign(e, { prompt: async () => undefined, userChoice: Promise.resolve({ outcome: "dismissed" }) });
      window.dispatchEvent(e);
    });
    await expect(installHint).toBeVisible({ timeout: 1000 });
  }).toPass();
  for (const p of ["/pricing", "/security", "/signup", "/login", "/forgot-password"]) {
    const r = await page.goto(p);
    expect(r!.headers()["content-security-policy"], p).toContain("nonce-");
  }
  expect(violations).toEqual([]);
});

test("the Security page describes protections and limits honestly", async ({ page }) => {
  await page.goto("/security");
  await expect(page.getByRole("heading", { level: 1, name: "Security" })).toBeVisible();
  await expect(page.getByText("No independent security audit")).toBeVisible();
  await expect(page.getByText("no SOC 2", { exact: false })).toBeVisible();
  await expect(page.getByText("bank-grade", { exact: false })).toHaveCount(0);
  const txt = await (await page.request.get("/.well-known/security.txt")).text();
  expect(txt).toContain("Contact:");
});

test("sign-up enforces the 12-character, non-common password policy and shows a strength meter", async ({ page }) => {
  await page.goto("/signup");
  const meter = page.getByTestId("password-strength");
  await page.getByLabel("Password", { exact: true }).fill("abc");
  await expect(meter).toContainText("Too short");
  await page.getByLabel("Password", { exact: true }).fill("correct horse battery staple 7!");
  await expect(meter).toContainText("Strong");
  await page.getByLabel("Password", { exact: true }).fill("short-pw-1");
  await page.getByLabel("Display name").fill("Weak");
  await page.getByLabel("Email").fill(uniqueEmail("weak"));
  await page.getByLabel("I am 18 or older.").check();
  await page.getByLabel(/I understand every SamIAm character is an AI/).check();
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(alertOf(page)).toContainText("at least 12 characters");
  // The server-error response must keep what was typed, including the two checkboxes.
  await expect(page.getByLabel("I am 18 or older.")).toBeChecked();
  await page.getByLabel("Password", { exact: true }).fill("passwordpassword");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(alertOf(page)).toContainText("too common");
});

test("repeated wrong passwords are throttled, and errors never reveal whether an account exists", async ({ page }) => {
  const email = await signUp(page, "brute");
  await expect(page).toHaveURL(/dashboard/);
  await page.context().clearCookies();
  const message = async () => {
    await logIn(page, email, "definitely-wrong-password");
    return alertOf(page).innerText();
  };
  const ghost = uniqueEmail("ghost");
  await logIn(page, ghost, "definitely-wrong-password");
  const unknownMessage = await alertOf(page).innerText();
  expect(await message()).toBe(unknownMessage);
  expect(unknownMessage).toBe("Email or password is incorrect.");
  let last = "";
  for (let i = 0; i < 9; i++) last = await message();
  expect(last).toContain("Too many attempts");
  // Even the right password is refused while locked out.
  await logIn(page, email, PASSWORD);
  await expect(alertOf(page)).toContainText("Too many attempts");
});

test("two-step login: set up an authenticator, get challenged at login, turn it off", async ({ page }) => {
  const email = await signUp(page, "mfa");
  await expect(page).toHaveURL(/dashboard/);
  await page.goto("/settings");
  await expect(page.getByTestId("mfa-off")).toBeVisible();
  await page.getByRole("button", { name: "Set up two-step login" }).click();
  const secret = (await page.getByTestId("mfa-secret").innerText()).trim();
  await expect(page.getByText("Save that setup key somewhere safe")).toBeVisible();
  await page.getByLabel("6-digit code").fill("000000");
  await page.getByRole("button", { name: "Turn on two-step login" }).click();
  await expect(alertOf(page)).toContainText("didn't work");
  await page.getByLabel("6-digit code").fill(totpCode(secret));
  await page.getByRole("button", { name: "Turn on two-step login" }).click();
  await expect(page.getByTestId("mfa-on")).toBeVisible();

  // Log in again: password alone is not enough.
  await page.context().clearCookies();
  await logIn(page, email, PASSWORD);
  await expect(page).toHaveURL(/login\/verify/);
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/login/);
  await logIn(page, email, PASSWORD);
  await page.getByLabel("6-digit code").fill("111111");
  await page.getByRole("button", { name: "Verify and log in" }).click();
  await expect(alertOf(page)).toContainText("didn't work");
  await page.getByLabel("6-digit code").fill(totpCode(secret));
  await page.getByRole("button", { name: "Verify and log in" }).click();
  await expect(page).toHaveURL(/dashboard/);

  // Turning it off needs the password.
  await page.goto("/settings");
  await page.locator("summary", { hasText: "Turn off two-step login" }).click();
  await page.getByLabel("Confirm with your password").fill("wrong-password-here");
  await page.getByRole("button", { name: "Turn off two-step login" }).click();
  await expect(alertOf(page)).toContainText("isn't right");
  await page.getByLabel("Confirm with your password").fill(PASSWORD);
  await page.getByRole("button", { name: "Turn off two-step login" }).click();
  await expect(page.getByTestId("mfa-off")).toBeVisible();
});

test("changing the password re-checks the old one, signs out other devices, and needs a good new one", async ({ page, browser }) => {
  const email = await signUp(page, "chpw");
  await expect(page).toHaveURL(/dashboard/);
  const other = await browser.newContext();
  const otherPage = await other.newPage();
  await logIn(otherPage, email, PASSWORD);
  await expect(otherPage).toHaveURL(/dashboard/);

  await page.goto("/settings");
  const form = page.getByTestId("change-password-form");
  await form.getByLabel("Current password").fill("not-my-password-1");
  await form.getByLabel("New password", { exact: true }).fill("another-long-passphrase-9");
  await form.getByLabel("Confirm new password").fill("another-long-passphrase-9");
  await form.getByRole("button", { name: "Change password" }).click();
  await expect(form.locator("p[role=alert]")).toContainText("isn't right");
  await form.getByLabel("Current password").fill(PASSWORD);
  await form.getByLabel("New password", { exact: true }).fill("tiny");
  await form.getByLabel("Confirm new password").fill("tiny");
  await form.getByRole("button", { name: "Change password" }).click();
  await expect(form.getByRole("alert")).toContainText("at least 12");
  await form.getByLabel("Current password").fill(PASSWORD);
  await form.getByLabel("New password", { exact: true }).fill("another-long-passphrase-9");
  await form.getByLabel("Confirm new password").fill("another-long-passphrase-9");
  await form.getByRole("button", { name: "Change password" }).click();
  await expect(form.getByRole("status")).toContainText("Every other device has been signed out");

  await otherPage.goto("/dashboard");
  await expect(otherPage).toHaveURL(/login/);
  await other.close();
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/dashboard/);
  await page.context().clearCookies();
  await logIn(page, email, "another-long-passphrase-9");
  await expect(page).toHaveURL(/dashboard/);
});

test("sign out of all devices, data export, and self-serve account deletion", async ({ page, browser }) => {
  const email = await signUp(page, "gdpr");
  await expect(page).toHaveURL(/dashboard/);
  await page.goto("/settings");

  const download = await page.request.get("/api/account/export");
  expect(download.status()).toBe(200);
  expect(download.headers()["content-disposition"]).toContain("attachment");
  expect(download.headers()["cache-control"]).toContain("no-store");
  const body = await download.json();
  expect(body.account.email).toBe(email);
  expect(JSON.stringify(body)).not.toMatch(/password|salt|token/i);

  const other = await browser.newContext();
  const otherPage = await other.newPage();
  await logIn(otherPage, email, PASSWORD);
  await expect(otherPage).toHaveURL(/dashboard/);
  await page.getByRole("button", { name: "Sign out of all devices" }).click();
  await expect(page).toHaveURL(/login/);
  await otherPage.goto("/dashboard");
  await expect(otherPage).toHaveURL(/login/);
  await other.close();

  await logIn(page, email, PASSWORD);
  await expect(page).toHaveURL(/dashboard/);
  await page.goto("/settings");
  await page.locator("summary", { hasText: "Delete my account" }).click();
  await page.getByLabel("Your password", { exact: true }).fill(PASSWORD);
  await page.getByLabel("Type DELETE to confirm", { exact: true }).fill("delete");
  await page.getByRole("button", { name: "Permanently delete my account" }).click();
  await expect(alertOf(page)).toContainText("Type DELETE");
  // Forms clear after an error (passwords are never kept), so type it again.
  await page.getByLabel("Your password", { exact: true }).fill(PASSWORD);
  await page.getByLabel("Type DELETE to confirm", { exact: true }).fill("DELETE");
  await page.getByRole("button", { name: "Permanently delete my account" }).click();
  await expect(page).toHaveURL(/deleted=1/);
  await logIn(page, email, PASSWORD);
  await expect(alertOf(page)).toContainText("Email or password is incorrect.");
});

test("sessions end after inactivity, and the API refuses requests without a session", async ({ page, context }) => {
  await signUp(page, "idle");
  await expect(page).toHaveURL(/dashboard/);
  const cookies = await context.cookies();
  const seen = cookies.find((c) => c.name === "samiam_seen");
  expect(seen).toBeTruthy();
  expect(cookies.find((c) => c.name === "samiam_session")?.httpOnly).toBe(true);
  expect(cookies.find((c) => c.name === "samiam_session")?.sameSite).toBe("Lax");
  await context.addCookies([{ ...seen!, value: String(Date.now() - 30 * 3600 * 1000) }]);
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/login\?reason=idle/);
  await expect(page.getByText("signed out after a period of inactivity")).toBeVisible();
  const api = await page.request.get("/api/account/export");
  expect(api.status()).toBe(401);
  const tts = await page.request.post("/api/tts", { data: {} });
  expect(tts.status()).toBe(401);
});

test("forgot-password gives the same answer for known and unknown emails", async ({ page }) => {
  const known = await signUp(page, "forgot");
  await expect(page).toHaveURL(/dashboard/);
  await page.context().clearCookies();
  const answer = async (email: string) => {
    await page.goto("/forgot-password");
    await page.getByLabel("Email").fill(email);
    await page.getByRole("button", { name: "Send reset link" }).click();
    return page.getByRole("status").innerText();
  };
  const a = await answer(known);
  const b = await answer(uniqueEmail("nobody"));
  expect(a).toBe(b);
  expect(a).toContain("If an account exists");
  await page.goto("/reset-password");
  await expect(page.getByText("invalid or has expired")).toBeVisible();
});
