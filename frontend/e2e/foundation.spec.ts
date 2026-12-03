import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const browserErrors = new WeakMap<Page, string[]>();
test.beforeEach(({ page }) => {
  const errors: string[] = [];
  browserErrors.set(page, errors);
  page.on("pageerror", error => errors.push(error.message));
});
test.afterEach(({ page }) => {
  expect(browserErrors.get(page)).toEqual([]);
});

async function checkAccessibility(page: Page) {
  await page.evaluate(() => document.fonts.ready);
  const { violations } = await new AxeBuilder({ page }).analyze();
  const serious = violations.filter(issue => issue.impact === "serious" || issue.impact === "critical")
    .map(issue => ({ id: issue.id, elements: issue.nodes.map(node => node.target) }));
  expect(serious).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBe(0);
}

test("shell landmarks, destinations, theme, skip link and route titles", async ({ page, colorScheme }, testInfo) => {
  const width = page.viewportSize()!.width;
  await page.goto("/");
  await expect(page).toHaveTitle("Home | MindHaven");
  await expect(page.locator("html")).toHaveClass(new RegExp(colorScheme || "light"));
  const nav = page.getByRole("navigation", { name: width < 1024 ? "Primary tabs" : "Primary", exact: true });
  const links = nav.getByRole("link");
  await expect(links).toHaveText(["Home", "Talk", "Library", "Reflect", "You"]);
  expect(await links.evaluateAll(nodes => nodes.map(node => node.getAttribute("href")))).toEqual(["/", "/talk", "/library", "/reflect", "/you"]);
  expect(await links.evaluateAll(nodes => nodes.every(node => {
    const rect = node.getBoundingClientRect();
    return rect.width >= 44 && rect.height >= 44;
  }))).toBe(true);
  await expect(page.getByRole("main")).toHaveCount(1);
  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: "Skip to content" });
  await expect(skip).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("main")).toBeFocused();
  await checkAccessibility(page);

  await nav.getByRole("link", { name: "Reflect" }).click();
  await expect(page).toHaveTitle("Reflect | MindHaven");
  await expect(nav.getByRole("link", { name: "Reflect" })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("link", { name: /journal calendar/i })).toHaveAttribute("href", "/journal/calendar");
  await expect(page.getByRole("link", { name: "Sign in", exact: true })).toBeVisible();
  await checkAccessibility(page);

  const output = process.env.PLAYWRIGHT_SCREENSHOT_DIR;
  if (output) {
    await mkdir(output, { recursive: true });
    await page.screenshot({ path: join(output, "shell-" + testInfo.project.name + ".png"), fullPage: true });
  }
});

test("showcase uses visible labels, keyboard dialogs and accessible page geometry", async ({ page }) => {
  await page.goto("/dev/components");
  await expect(page).toHaveTitle("Component showcase | MindHaven");
  await expect(page.getByRole("heading", { level: 1, name: "Component showcase" })).toBeVisible();
  await expect(page.getByRole("main")).toHaveCount(1);
  await expect(page.getByRole("textbox", { name: "Reflection" })).toHaveAccessibleDescription("Write a few words to save this reflection.");
  await expect(page.getByRole("combobox", { name: "Activity" })).toBeVisible();
  await expect(page.getByRole("switch", { name: "Reduce motion" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Saving" })).toBeDisabled();
  await page.getByRole("button", { name: "Calm" }).click();
  await expect(page.getByRole("button", { name: "Calm" })).toHaveAttribute("aria-pressed", "true");
  await checkAccessibility(page);

  for (const [triggerName, name] of [["Open dialog", "Save your reflection?"], ["Open sheet", "Activity details"]]) {
    const trigger = page.getByRole("button", { name: triggerName });
    await trigger.focus();
    await page.keyboard.press("Enter");
    const dialog = page.getByRole("dialog", { name });
    await expect(dialog).toBeVisible();
    await page.keyboard.press("Tab");
    await expect(dialog.locator(":focus")).toHaveCount(1);
    await page.keyboard.press("Tab");
    await expect(dialog.locator(":focus")).toHaveCount(1);
    await checkAccessibility(page);
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();
  }

  await page.getByRole("button", { name: "Show toast" }).click();
  await expect(page.getByText("Reflection saved", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Dismiss notification" })).toBeVisible();
  await checkAccessibility(page);
});

async function mockSignedInSession(page: Page) {
  await page.route("**/api/auth/session", route => route.fulfill({ json: { user: { id: "fixture-user", name: "Test visitor" } } }));
  const token = "fixture." + Buffer.from(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 3600 })).toString("base64url") + ".fixture";
  await page.route("**/api/access-token", route => route.fulfill({ json: { token } }));
}

test("saved accessibility preferences apply across routes and update when saved", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await mockSignedInSession(page);
  let accessibility = { reduceMotion: true, largeText: true };
  await page.route("http://localhost:8788/api/**", async route => {
    const headers = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "GET, PUT, OPTIONS" };
    const request = route.request();
    if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers });
    if (request.url().endsWith("/preferences")) {
      if (request.method() === "PUT") accessibility = request.postDataJSON().accessibility;
      return route.fulfill({ headers, json: { data: { language: "en", timezone: "UTC", activityTypes: [], supportModes: [], accessibility } } });
    }
    if (request.url().includes("/emergency/check/")) return route.fulfill({ headers, json: { hasEmergencyContact: true } });
    return route.fulfill({ headers, json: { data: [], sessions: [], success: true } });
  });
  await page.goto("/reflect");
  const root = page.locator("html");
  await expect(root).toHaveAttribute("data-large-text", "true");
  await expect(root).toHaveAttribute("data-reduce-motion", "true");
  await expect(root).toHaveCSS("font-size", "18px");

  await page.goto("/settings");
  await expect(page.getByRole("combobox", { name: "Theme Preference" })).toBeEnabled();
  await page.getByRole("checkbox", { name: "Larger text" }).uncheck();
  await page.getByRole("checkbox", { name: "Reduce motion" }).uncheck();
  await page.getByRole("button", { name: "Save preferences" }).click();
  await expect(page.getByText("Preferences saved.", { exact: true })).toBeVisible();
  await expect(root).toHaveCSS("font-size", "16px");
  await expect(root).toHaveAttribute("data-reduce-motion", "false");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(root).toHaveAttribute("data-reduce-motion", "true");
});

test("distress suggestions keep support first and focused inside the foundation shell", async ({ page }) => {
  await mockSignedInSession(page);
  const recommendationRequests: unknown[] = [];
  await page.route("http://localhost:8788/api/**", route => {
    const headers = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "GET, POST, OPTIONS" };
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers });
    if (path === "/api/me/recommendations" && request.method() === "POST") {
      recommendationRequests.push(request.postDataJSON());
      return route.fulfill({ headers, json: { data: {
        runId: "fixture-run",
        rulesVersion: "fixture",
        personalized: false,
        support: { title: "Support is available", body: ["Reach out if you need support."], contacts: [{ label: "Fixture support", tel: "+10000000000" }] },
        items: [],
        emptyReason: "NO_MATCHING_ACTIVITY",
      } } });
    }
    if (path.includes("/emergency/check/")) return route.fulfill({ headers, json: { hasEmergencyContact: true } });
    return route.fulfill({ headers, json: { data: [], sessions: [], success: true } });
  });

  await page.goto("/");
  const distress = page.getByRole("button", { name: /finding it hard to cope/i });
  const submit = page.getByRole("button", { name: "Show suggestions" });
  await expect(submit).toBeDisabled();
  await distress.click();
  await submit.click();
  await expect(page).toHaveURL(/\/suggestions$/);
  await expect(page).toHaveTitle("Your suggestions | MindHaven");
  expect(recommendationRequests).toEqual([expect.objectContaining({ distress: true })]);

  const main = page.getByRole("main");
  await expect(main).toHaveCount(1);
  await expect(main.getByRole("heading", { level: 1 })).toHaveText("Your suggestions");
  const nav = page.getByRole("navigation", { name: /^Primary( tabs)?$/ });
  await expect(nav.getByRole("link", { name: "Home" })).toHaveAttribute("aria-current", "location");
  await expect(main.locator("section[data-section]").first()).toHaveAttribute("data-section", "support");
  const support = main.getByRole("region", { name: "Support is available" });
  await expect(support.getByRole("heading")).toBeFocused();
  await expect(support.locator('[aria-live="assertive"]')).toBeVisible();
  await expect(support.getByRole("link", { name: /fixture support/i })).toHaveAttribute("href", "tel:+10000000000");
  await expect(support.locator('a[href="/chat"]')).toHaveCount(0);
  await expect(main.locator('[data-section="empty"]').getByRole("link", { name: /chat/i })).toHaveAttribute("href", "/chat");
  await checkAccessibility(page);
});
