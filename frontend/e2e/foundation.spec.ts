import { mkdir } from "node:fs/promises";
import { createRequire } from "node:module";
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
  await expect(links).toHaveText(["Home", "Talk (log in required)", "Library (log in required)", "Reflect (log in required)", "You (log in required)"]);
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
  await expect(page.getByRole("heading", { name: "Log in to use your reflection tools" })).toBeVisible();
  await checkAccessibility(page);

  const output = process.env.PLAYWRIGHT_SCREENSHOT_DIR;
  if (output) {
    await mkdir(output, { recursive: true });
    await page.screenshot({ path: join(output, "shell-" + testInfo.project.name + ".png"), fullPage: true });
  }
});

test("signed-out protected routes gate API work and Log in returns to the requested page", async ({ page }) => {
  test.setTimeout(120_000);
  let loggedIn = false;
  let tokenAllowed = false;
  const protectedRequests: string[] = [];
  await page.route("**/api/auth/session", route => route.fulfill({ json: loggedIn ? { user: { id: "library-fixture", name: "Test visitor" } } : {} }));
  await page.route("**/api/auth/providers", route => route.fulfill({ json: { credentials: { id: "credentials", type: "credentials", name: "Credentials" } } }));
  await page.route("**/api/auth/csrf", route => route.fulfill({ json: { csrfToken: "fixture" } }));
  await page.route("**/api/auth/callback/credentials", route => {
    loggedIn = true;
    tokenAllowed = true;
    return route.fulfill({ json: { url: new URL("/auth/login", route.request().url()).href } });
  });
  await page.route("**/api/access-token", route => {
    protectedRequests.push("access-token");
    const token = "fixture." + Buffer.from(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 3600 })).toString("base64url") + ".fixture";
    return route.fulfill(tokenAllowed ? { json: { token } } : { status: 401, json: {} });
  });
  await page.route("http://localhost:8788/api/**", route => {
    const headers = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" };
    if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers });
    const path = new URL(route.request().url()).pathname;
    protectedRequests.push(path);
    if (path.includes("/emergency/check/")) return route.fulfill({ headers, json: { hasEmergencyContact: true } });
    if (path.endsWith("/preferences")) return route.fulfill({ headers, json: { data: { accessibility: {} } } });
    return route.fulfill({ headers, json: { data: [], nextCursor: null } });
  });

  const main = page.getByRole("main");
  for (const path of ["/talk", "/chat", "/history", "/text", "/voice", "/multimodal", "/reflect",
    "/mood", "/journal", "/journal/calendar", "/insights", "/suggestions", "/you", "/profile",
    "/settings", "/setup/emergency-contact", "/auth/change-password", "/library?source=test"]) {
    await page.goto(path);
    await expect(main.getByRole("heading", { name: /^Log in to / })).toBeVisible();
    await expect(main.getByText(/network failure|check your connection/i)).toHaveCount(0);
  }
  expect(protectedRequests).toEqual([]);
  await expect(main.getByRole("heading", { name: "Log in to use your library" })).toBeVisible();
  await checkAccessibility(page);
  await main.getByRole("link", { name: "Log in" }).click();
  await expect(page).toHaveTitle("Log in | MindHaven");
  await expect(main.getByRole("heading", { name: "Log in" })).toBeVisible();
  await main.getByLabel("Email").fill(["fixture", "example.test"].join("@"));
  await main.getByLabel("Password", { exact: true }).fill("fixture-only");
  await main.getByRole("button", { name: "Log in" }).click();
  await expect(page).toHaveURL(/\/library\?source=test$/);
  await expect(main.getByRole("heading", { name: "Activity library" })).toBeVisible();
  await expect.poll(() => protectedRequests.includes("/api/content")).toBe(true);

  protectedRequests.length = 0;
  tokenAllowed = false;
  await page.reload();
  await expect(main.getByRole("heading", { name: "Log in to use your library" })).toBeVisible();
  await expect(main.getByText(/network failure|check your connection/i)).toHaveCount(0);
  expect(protectedRequests).toContain("access-token");
  expect(protectedRequests).not.toContain("/api/content");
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

type CatalogueFixture = {
  id: string;
  title: string;
  durationSeconds: number;
  type: string;
  image: { path: string };
  audio: { path: string };
};

const catalogueFixture: CatalogueFixture[] = [
  { id: "db31005e-4e35-5f2d-a72d-bb2d4f9c8f4f", title: "Soft Rain", durationSeconds: 600, type: "sleep", image: { path: "/media/images/soft-rain-v1.webp" }, audio: { path: "/media/audio/soft-rain-v1.mp3" } },
  { id: "b353aa11-ee31-5ad8-8a4a-a8d65f0f7d76", title: "4-7-8 Breathing", durationSeconds: 304, type: "breathing", image: { path: "/media/images/breathing-4-7-8-v1.webp" }, audio: { path: "/media/audio/breathing-4-7-8-v1.mp3" } },
  { id: "c2337ac3-ebb8-51c8-91ad-2a5cbadb51d1", title: "Box Breathing", durationSeconds: 304, type: "breathing", image: { path: "/media/images/box-breathing-v1.webp" }, audio: { path: "/media/audio/box-breathing-v1.mp3" } },
];

async function mockHomeApi(page: Page, unavailable = false) {
  const now = new Date("2026-12-04T04:00:00Z");
  await page.clock.setFixedTime(now);
  await page.route("**/api/auth/session", route => route.fulfill({ json: { user: { id: "home-fixture", name: "Maya Example" } } }));
  const token = "fixture." + Buffer.from(JSON.stringify({ exp: Date.parse("2026-12-05T04:00:00Z") / 1000 })).toString("base64url") + ".fixture";
  await page.route("**/api/access-token", route => route.fulfill({ json: { token } }));
  const requireFixture = createRequire(join(process.cwd(), "package.json"));
  const { recommend, RULES_VERSION } = requireFixture("../backend/src/recommendations/engine.js");
  const { reasonText, needsSupport, SUPPORT_BLOCK } = requireFixture("../backend/src/recommendations/reasons.js");
  const catalog = (requireFixture("../content/catalog.json").items as (CatalogueFixture & { status: string; needTags: string[] })[])
    .filter(item => item.status === "published")
    .map(item => ({ ...item, hasAudio: Boolean(item.audio), imageUrl: item.image?.path ?? null }));
  const { title, body, contacts } = SUPPORT_BLOCK;
  const writes: { path: string; body: unknown }[] = [];
  const catalogueReads = new Set<string>();

  await page.route("http://localhost:8788/api/**", async route => {
    const headers = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "GET, POST, PATCH, OPTIONS" };
    const request = route.request();
    const method = request.method();
    const url = new URL(request.url());
    const path = url.pathname;
    if (method === "OPTIONS") return route.fulfill({ status: 204, headers });
    if (unavailable) return route.fulfill({ status: 503, headers, json: { success: false } });
    if (method === "POST" || method === "PATCH") writes.push({ path, body: request.postDataJSON() });
    if (path === "/api/profile") return route.fulfill({ headers, json: { full_name: "Maya Example" } });
    if (path.includes("/emergency/check/")) return route.fulfill({ headers, json: { hasEmergencyContact: true } });
    if (path.endsWith("/preferences")) return route.fulfill({ headers, json: { data: { accessibility: {} } } });

    const catalogueItem = catalogueFixture.find(item => path.startsWith("/api/content/" + item.id));
    if (catalogueItem) {
      if (path.endsWith("/playback")) return route.fulfill({ headers, json: { data: { url: "http://localhost:4381" + catalogueItem.audio.path } } });
      catalogueReads.add(catalogueItem.id);
      return route.fulfill({ headers, json: { data: { ...catalogueItem, imageUrl: catalogueItem.image.path, hasAudio: true } } });
    }
    if (path === "/api/me/mood-checkins") {
      if (method === "POST") return route.fulfill({ headers, json: { data: { id: "fixture-mood" } } });
      const entries = writes.filter(entry => entry.path === path).map(({ body }, index) => ({
        ...(body as { moodLabel: string; energyScore?: number }), id: "fixture-mood-" + index, createdAt: now.toISOString(),
      }));
      return route.fulfill({ headers, json: { data: entries, nextCursor: null } });
    }
    if (path === "/api/me/activity-sessions") return route.fulfill({ headers, json: { data: { id: "fixture-session" } } });
    if (path === "/api/me/recommendations" && method === "POST") {
      const input = request.postDataJSON();
      const result = recommend(input, { now, userId: "home-fixture", timeZone: input.timezone, catalog, personalized: false });
      const items = (result.items as { item: typeof catalog[number]; position: number; reasonCodes: string[] }[]).map(({ item, position, reasonCodes }) => ({
        position, contentItemId: item.id, title: item.title, type: item.type,
        durationSeconds: item.durationSeconds, hasAudio: item.hasAudio, imageUrl: item.imageUrl,
        reasonCodes, reason: reasonText(reasonCodes, { feeling: input.feeling, minutes: input.minutes, timeOfDay: result.timeOfDay, type: item.type }),
      }));
      return route.fulfill({ headers, json: { data: {
        runId: "home-suggestions-fixture", rulesVersion: RULES_VERSION, personalized: false,
        support: needsSupport(input) ? { title, body, contacts } : null, items, emptyReason: null,
      } } });
    }
    return route.fulfill({ headers, json: { data: [], sessions: [], success: true } });
  });

  return { writes, catalogueReads };
}

async function captureHomeState(page: Page, screen: string, state: string, project: string, fullPage = true) {
  const root = process.env.PLAYWRIGHT_REDESIGN_SCREENSHOT_DIR;
  if (!root) return;
  const folder = join(root, screen);
  await mkdir(folder, { recursive: true });
  if (fullPage) await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: join(folder, "app-" + state + "-" + project + ".png"), fullPage, animations: "disabled" });
}

async function checkActivityTones(page: Page, cards: string) {
  const paints = await page.locator(cards).evaluateAll(nodes => {
    const tone: Record<string, string> = { sleep: "tertiary-container", breathing: "secondary-container", meditation: "sunshine-container" };
    const root = getComputedStyle(document.documentElement);
    const surface = getComputedStyle(document.querySelector(".app-shell")!).backgroundColor;
    return nodes.map(node => {
      const color = getComputedStyle(node);
      const token = tone[node.getAttribute("data-activity-type")!];
      const expected = root.getPropertyValue("--" + token).trim().split(/\s+/).join(", ");
      return { matches: color.backgroundColor === "rgb(" + expected + ")", distinct: color.backgroundColor !== surface };
    });
  });
  expect(paints.length).toBeGreaterThan(0);
  expect(paints.every(({ matches, distinct }) => matches && distinct)).toBe(true);
}

test.describe("Home hub redesign", () => {
  test.use({ timezoneId: "Asia/Kolkata" });

  test("signed-out welcome uses the shared shell and accessible authentication links", async ({ page, colorScheme }, testInfo) => {
    await page.goto("/");
    const main = page.getByRole("main");
    await expect(main.getByRole("heading", { level: 1 })).toHaveText("Welcome to MindHaven");
    await expect(main.getByRole("link", { name: "Sign up" })).toHaveAttribute("href", "/auth/signup");
    await expect(main.getByRole("link", { name: "Log in" })).toHaveAttribute("href", "/auth/login");
    await expect(main.getByText("MindHaven is an AI companion, not a therapist.")).toBeVisible();
    for (const feature of ["Check in with yourself", "Talk things through", "Calming library"]) {
      await expect(main.getByRole("heading", { name: feature })).toBeVisible();
    }
    await expect(main.getByRole("link", { name: "Tele-MANAS 14416" })).toHaveAttribute("href", "tel:14416");
    await expect(main.getByRole("link", { name: "Emergency 112" })).toHaveAttribute("href", "tel:112");
    await expect(main.getByRole("link", { name: "Privacy" })).toHaveAttribute("href", "/privacy");
    const illustration = main.locator("[data-home-illustration]");
    await expect(illustration).toHaveAttribute("aria-hidden", "true");
    await expect(illustration).toHaveCSS("filter", "none");
    await expect(illustration).toHaveCSS("background-image", /haven.webp/);
    await expect(illustration).toHaveCSS("opacity", colorScheme === "dark" ? "0.72" : "1");
    await checkAccessibility(page);
    await captureHomeState(page, "home_redesigned", "signed-out", testInfo.project.name);
    await page.getByRole("button", { name: /^(Switch to (light|dark) theme|Light mode|Dark mode)$/ }).click();
    await expect(illustration).toHaveCSS("opacity", colorScheme === "dark" ? "1" : "0.72");
  });

  test("signed-in Home saves one private check-in and starts a real catalogue item through the player", async ({ page }, testInfo) => {
    const { writes, catalogueReads } = await mockHomeApi(page);
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Good morning, Maya");
    const save = page.getByRole("button", { name: "Just save my check-in" });
    await expect(save).toBeDisabled();
    await page.getByRole("button", { name: "Calm", exact: true }).click();
    await expect(page.getByRole("button", { name: "Calm", exact: true })).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name: "Medium", exact: true }).click();
    await page.getByRole("button", { name: "10 min", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Box Breathing" })).toBeVisible();
    expect(catalogueReads.size).toBe(3);
    await checkActivityTones(page, "[data-activity-type]");
    await checkAccessibility(page);
    await captureHomeState(page, "home_redesigned", "signed-in", testInfo.project.name);

    await save.click();
    const confirmation = page.getByRole("status").filter({ hasText: /Saved\. See it in Reflect/ });
    await expect(confirmation).toBeVisible();
    await expect(confirmation).toHaveAttribute("aria-live", "polite");
    const moodLink = confirmation.getByRole("link", { name: "See it in Reflect → Mood" });
    await expect(moodLink).toHaveAttribute("href", "/mood");
    expect(writes).toEqual([{ path: "/api/me/mood-checkins", body: { moodLabel: "calm", energyScore: 6 } }]);
    const saved = page.getByRole("button", { name: "Saved ✓", exact: true });
    await expect(saved).toHaveAttribute("aria-disabled", "true");
    await expect(saved).not.toHaveAttribute("disabled", "");
    await expect(saved).toHaveCSS("opacity", "1");
    await saved.press("Enter");
    expect(writes).toHaveLength(1);
    await checkAccessibility(page);
    await captureHomeState(page, "home_redesigned", "signed-in-saved", testInfo.project.name);

    if (page.viewportSize()!.width >= 1024) {
      const nav = page.getByRole("navigation", { name: "Primary", exact: true });
      const sidebar = page.locator("aside").filter({ has: nav });
      const beforeScroll = await sidebar.boundingBox();
      expect(beforeScroll?.y).toBe(0);
      await page.mouse.move(900, 630);
      await page.mouse.wheel(0, 650);
      await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(100);
      expect(await sidebar.boundingBox()).toEqual(beforeScroll);
      await expect(nav.getByRole("link", { name: "Library", exact: true })).toBeInViewport({ ratio: 1 });
      await captureHomeState(page, "home_redesigned", "sidebar-scrolled", testInfo.project.name, false);
    }

    const rain = page.locator('[data-player="' + catalogueFixture[0].id + '"]');
    await rain.getByRole("button", { name: "Start", exact: true }).click();
    await expect(rain.getByRole("button", { name: "Pause" })).toBeVisible();
    await rain.getByRole("button", { name: "Pause" }).click();
    await expect(rain.locator("audio")).toHaveJSProperty("paused", true);
    await rain.getByRole("button", { name: "Forward 10s" }).click();
    expect(await rain.locator("audio").evaluate(node => (node as HTMLAudioElement).currentTime)).toBeGreaterThanOrEqual(10);
    await rain.getByRole("button", { name: "Mute", exact: true }).click();
    await expect(rain.locator("audio")).toHaveJSProperty("muted", true);
    await rain.getByRole("button", { name: "Play", exact: true }).click();
    expect(writes.slice(1, 3).map(entry => entry.path)).toEqual([
      "/api/content/" + catalogueFixture[0].id + "/playback",
      "/api/me/activity-sessions",
    ]);
    await rain.getByRole("button", { name: "Stop activity" }).click();
    await expect(rain.getByRole("heading", { name: "Did this help?" })).toBeVisible();
    await checkAccessibility(page);

    for (const [index, selection] of ["20 min", "High", "Happy", /finding it hard to cope/i].entries()) {
      if (index !== 0) {
        await save.click();
        await expect(confirmation).toBeVisible();
      }
      await page.getByRole("button", { name: selection, exact: true }).click();
      await expect(confirmation).toHaveCount(0);
      await expect(save).toBeEnabled();
    }
    await save.click();
    await moodLink.click();
    await expect(page).toHaveURL(/\/mood$/);
    await expect(page.getByRole("heading", { name: "Mood check-in" })).toBeVisible();
  });

  for (const distress of [false, true]) {
    const state = distress ? "struggling" : "normal";
    test(state + " suggestions use the shell, accessible cards and the correct support treatment", async ({ page }, testInfo) => {
      const { writes } = await mockHomeApi(page);
      await page.goto("/");
      const timezone = await page.evaluate(() => Intl.DateTimeFormat().resolvedOptions().timeZone);
      await page.getByRole("button", { name: distress ? /finding it hard to cope/i : "Calm" }).click();
      if (!distress) await page.getByRole("button", { name: "10 min", exact: true }).click();
      await page.getByRole("button", { name: "Show suggestions" }).click();
      await expect(page).toHaveURL(/\/suggestions$/);
      await expect(page.getByRole("main")).toHaveCount(1);
      const support = page.locator('[data-section="support"]');
      await expect(page.locator('[data-section="suggestion"]')).toHaveCount(distress ? 2 : 3);
      await checkActivityTones(page, "[data-activity-type]");
      await expect(page.locator('[data-section="suggestion"] img')).toHaveCount(distress ? 0 : 3);
      await expect(page.locator('[data-section="personalisation-note"]').getByRole("link")).toHaveAttribute("href", "/you");
      if (distress) {
        await expect(page.locator("main section[data-section]").first()).toHaveAttribute("data-section", "support");
        await expect(support.getByRole("heading")).toBeFocused();
        await expect(support.locator('[aria-live="assertive"]')).toBeVisible();
        await expect(support.locator('a[href^="tel:"]')).toHaveCount(3);
        await expect(support.locator('a[href="/talk"]')).toHaveCount(0);
      } else {
        await expect(support).toHaveCount(0);
        expect(writes).toEqual([{ path: "/api/me/recommendations", body: { feeling: "calm", minutes: 10, timezone } }]);
        const main = page.getByRole("main");
        await expect(main.getByRole("heading", { level: 1 })).toHaveText("Your suggestions");
        await expect(main.getByText(/^(Right now|Suggestions for right now)$/i)).toHaveCount(0);
        await expect(main.getByRole("link", { name: "Get new suggestions" })).toHaveAttribute("href", "/#right-now");
        const reasons = await main.locator("[data-suggestion-reason]").allTextContents();
        expect(reasons).toEqual([
          "Because you said you feel calm and it's morning",
          "Because you said you feel calm and it fits in the 10 minutes you have",
          "A gentle option for any moment",
        ]);
      }
      await checkAccessibility(page);
      await captureHomeState(page, "suggestions_struggling", state, testInfo.project.name);
    });
  }

  test("recoverable catalogue and background API failures do not raise a dev application error", async ({ page }) => {
    const applicationErrors: string[] = [];
    page.on("console", message => {
      if (message.type() === "error" && !message.text().startsWith("Failed to load resource:")) {
        applicationErrors.push(message.text());
      }
    });
    await mockHomeApi(page, true);
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Good morning, Maya");
    await expect(page.getByRole("status").filter({ hasText: "Activities are unavailable right now." })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Safety First" })).toHaveCount(0);
    expect(applicationErrors).toEqual([]);
  });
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
  await page.getByRole("switch", { name: "Larger text" }).click();
  await page.getByRole("switch", { name: "Reduce motion" }).click();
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
  await expect(support.locator('a[href="/talk"]')).toHaveCount(0);
  await expect(main.locator('[data-section="empty"]').getByRole("link", { name: /chat/i })).toHaveAttribute("href", "/talk");
  await checkAccessibility(page);
});
