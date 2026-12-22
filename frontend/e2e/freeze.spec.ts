import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { mkdir, readdir, writeFile } from "node:fs/promises";
import { join, relative, sep } from "node:path";

const output = process.env.MINDHAVEN_FREEZE_DIR;
const retired = ["/chat", "/history", "/text", "/voice", "/multimodal"];
const root = join(process.cwd(), "app");

if (output) for (const signedIn of [false, true]) {
  test("freeze " + (signedIn ? "member" : "guest"), async ({ page }, info) => {
    test.setTimeout(900_000);
    const dir = join(output, info.project.name, signedIn ? "member" : "guest");
    await mkdir(dir, { recursive: true });
    const routes = (await readdir(root, { recursive: true }))
      .filter(file => /(^|[\\/])page(\.dev)?\.tsx$/.test(file))
      .map(file => "/" + relative(root, join(root, file, "..")).split(sep).join("/"))
      .concat(retired).sort();
    const errors: string[] = [];
    page.on("pageerror", error => errors.push(error.name));
    await page.clock.setFixedTime(new Date("2026-12-22T06:30:00Z"));
    await page.route("**/api/auth/session", route => route.fulfill({
      json: signedIn ? { user: { id: "phase2a-test-freeze", name: "Test visitor" } } : {},
    }));
    const token = "fixture." + Buffer.from(JSON.stringify({ exp: 1900000000 })).toString("base64url") + ".fixture";
    await page.route("**/api/access-token", route => route.fulfill({
      status: signedIn ? 200 : 401, json: signedIn ? { token } : {},
    }));
    await page.route("http://localhost:8788/api/**", route => {
      const headers = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" };
      if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers });
      const path = new URL(route.request().url()).pathname;
      const json = path.includes("/emergency/check/") ? { hasEmergencyContact: true }
        : path.endsWith("/preferences") ? { data: { language: "en", timezone: "UTC", activityTypes: [], supportModes: [], accessibility: {} } }
        : path === "/api/profile" ? { full_name: "Test visitor" }
        : path === "/api/journal/list" ? { success: true, data: { journals: [] } }
        : path === "/api/journal/today" ? { success: true, data: null }
        : { data: [], sessions: [], success: true, nextCursor: null };
      return route.fulfill({ headers, json });
    });
    for (const path of routes) {
      const slug = path.slice(1).replaceAll("/", "-") || "home";
      const response = await page.goto(path + (retired.includes(path) ? "?sessionId=phase2a-test-freeze" : ""));
      expect.soft(response?.ok(), slug).toBeTruthy();
      await page.waitForLoadState("networkidle");
      await page.evaluate(() => document.fonts.ready);
      const url = new URL(page.url());
      if (retired.includes(path)) {
        expect.soft(url.pathname).toBe("/talk");
        expect.soft(url.searchParams.get("sessionId")).toBe("phase2a-test-freeze");
      }
      const protectedRoutes = ['/talk','/library','/reflect','/journal','/journal/calendar','/mood','/insights','/suggestions','/you','/profile','/settings','/setup/emergency-contact','/auth/change-password'];
      if (!signedIn && protectedRoutes.includes(url.pathname)) {
        const link = page.locator('main a[href*="returnTo="]').first();
        await expect.soft(link, slug).toHaveAttribute('href', /auth\/login\?returnTo=/);
        const href = await link.getAttribute('href', { timeout: 1000 }).catch(() => null);
        expect.soft(new URL(href || '/', url.origin).searchParams.get('returnTo'), slug).toBe(url.pathname + url.search);
      }
      await page.screenshot({ path: join(dir, slug + ".png"), fullPage: true, animations: "disabled" });
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      const { violations } = await new AxeBuilder({ page }).analyze();
      const serious = violations.filter(v => ["critical", "serious"].includes(v.impact || ""))
        .map(v => ({ rule: v.id, count: v.nodes.length }));
      const result = { path, destination: url.pathname, overflow, serious, errors: errors.splice(0) };
      await writeFile(join(dir, slug + ".json"), JSON.stringify(result));
      expect.soft(result.errors, slug).toEqual([]);
      expect.soft(overflow, slug).toBeLessThanOrEqual(0);
      expect.soft(serious, slug).toEqual([]);
      if (signedIn && path === '/journal/calendar') {
        await expect(page.getByRole('grid')).toHaveCount(0);
        const today = page.getByRole('button', { name: /22 December 2026/ });
        await expect(today).toHaveAttribute('aria-current', 'date');
        await today.focus();
        await expect(today).toBeFocused();
        await today.press('Enter');
        await expect(page).toHaveURL(/\/journal\?date=2026-12-22$/);
      }
    }
  });
}
