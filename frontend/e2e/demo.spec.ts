import { createRequire } from 'node:module';
import { join } from 'node:path';
import { SUPPORT_BLOCK } from '../../contracts/recommendationSafety.mjs';
import { expect, test } from "@playwright/test";

test("demo keeps changes in the tab, blocks backend calls and clears on exit", async ({ page, context }) => {
  page.setDefaultTimeout(8000);
  const leaks: string[] = [];
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  await context.route("**/api/**", route => {
    const url = new URL(route.request().url());
    if (url.pathname === "/api/auth/session") return route.fulfill({ json: {} });
    if (url.pathname.startsWith("/api/auth/")) return route.continue();
    leaks.push(url.pathname);
    return route.abort();
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Try demo" }).click();
  const exit = page.getByRole("button", { name: "Exit demo" });
  await expect(exit).toBeVisible();
  await expect(page.getByText("Soft Rain", { exact: true })).toBeVisible();

  for (const trigger of [/finding it hard to cope/i, /^overwhelmed$/i]) {
    await page.goto("/");
    await page.getByRole("button", { name: trigger }).click();
    // Match the keyboard focus modality of browser reload and keep the pointer off the links.
    await page.mouse.move(0, 0);
    await page.getByRole("button", { name: "Show suggestions" }).press("Enter");
    const first = page.locator("main section[data-section]").first();
    await expect(first).toHaveAttribute("data-section", "support");
    await expect(first.getByRole("heading")).toHaveText(SUPPORT_BLOCK.title);
    await expect(first.getByRole("heading")).toBeFocused();
    await expect(first.getByRole("link")).toHaveCount(SUPPORT_BLOCK.contacts.length);
    await expect(page.locator('[data-section="suggestion"]')).toHaveCount(2);
    await expect(page.getByRole('heading', { name: 'Two short breathing resets' })).toBeVisible();
    const output = process.env.MINDHAVEN_FREEZE_DIR;
    const id = test.info().project.name + (trigger.source.includes('overwhelmed') ? '-overwhelmed' : '-flag');
    const capture = async (state: string) => {
      await page.evaluate(() => document.fonts.ready);
      return first.screenshot({ animations: 'disabled', path: join(output!, '..', 'support-reload', id + '-' + state + '.png') });
    };
    const before = output && await capture('before');
    await page.reload();
    await expect(first).toHaveAttribute("data-section", "support");
    await expect(first.getByRole("heading")).toBeFocused();
    await expect(first.locator('[aria-live="assertive"]')).toBeVisible();
    if (before) {
      // Use the same anti-aliasing policy as tests/freeze-diff.mjs.
      const { utils } = createRequire(join(process.cwd(), 'package.json'))('playwright-core/lib/coreBundle');
      const diff = utils.getComparator('image/png')(await capture('after'), before, { threshold: 0.1, maxDiffPixels: 0 });
      expect(diff?.errorMessage).toBeUndefined();
    }
    await expect(first.locator('a[href="/talk"]')).toHaveCount(0);
    expect(await page.evaluate(() => localStorage.getItem('mindhaven-suggestions-v1'))).toBeNull();
    await page.getByRole('link', { name: 'Back to Home' }).click();
    await expect.poll(() => page.evaluate(() => sessionStorage.getItem('mindhaven-suggestions-v1') === null)).toBe(true);
  }
  const other = await context.newPage();
  await other.goto("/talk");
  await expect(other.getByRole("heading", { name: "Log in to talk with MindHaven" })).toBeVisible();
  await other.close();

  await page.goto("/mood");
  await page.getByRole("button", { name: /^happy$/i }).click();
  const energy = page.getByRole("group", { name: /Energy score/ });
  await energy.getByRole("button", { name: "7", exact: true }).click();
  await expect(energy.getByRole("button", { name: "7", exact: true })).toHaveAttribute("aria-pressed", "true");
  await page.locator("textarea").fill("Demo test note");
  await page.getByRole("button", { name: "Save check-in" }).click();
  await expect(page.getByText("Check-in saved.")).toBeVisible();
  await page.reload();
  await expect(page.getByText("Demo test note")).toBeVisible();

  await page.goto("/talk");
  await page.getByRole("textbox", { name: "Message", exact: true }).fill("Hello demo");
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page.getByRole("log").getByText("What part of today would you like to talk about first?")).toBeVisible();

  await page.getByRole("button", { name: "Voice", exact: true }).click();
  await page.getByRole("button", { name: "Try sample voice message" }).click();
  await expect(page.getByRole("log").getByText(/Sample voice message/)).toBeVisible();

  await page.goto("/journal");
  await expect(page.getByText("A small pause", { exact: true })).toBeVisible();
  const entry = page.getByRole("textbox", { name: "Entry", exact: true });
  await entry.fill("A small demo reflection.");
  await page.getByRole("button", { name: "Next prompt" }).click();
  await page.getByRole("button", { name: "Use prompt" }).click();
  await expect(entry).toHaveValue(/^A small demo reflection\.\s+What would/);
  await page.getByRole("button", { name: "Expand", exact: true }).click();
  await expect(entry).toHaveAttribute("rows", "16");
  await page.getByRole("button", { name: "Add entry" }).click();
  await expect(page.getByText("Entry saved.")).toBeVisible();
  await page.goto("/settings");
  await page.getByRole("button", { name: "Edit name" }).click();
  await page.getByLabel("Full name").fill("River Demo");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("heading", { name: "River Demo" })).toBeVisible();
  const preferences = page.getByRole("region", { name: "Wellbeing preferences" });
  await preferences.getByLabel("Language").selectOption("hi");
  await preferences.getByLabel("Time zone").selectOption("UTC");
  await preferences.getByLabel("Breathing").check();
  await preferences.getByLabel("Conversation").check();
  await preferences.getByRole("switch", { name: "Larger text" }).click();
  await preferences.getByRole("button", { name: "Save preferences" }).click();
  await expect(preferences.getByText("Preferences saved.")).toBeVisible();
  await page.reload();
  await expect(preferences.getByLabel("Language")).toHaveValue("hi");
  await expect(preferences.getByLabel("Time zone")).toHaveValue("UTC");
  await expect(preferences.getByLabel("Breathing")).toBeChecked();
  await expect(preferences.getByLabel("Conversation")).toBeChecked();
  await expect(preferences.getByRole("switch", { name: "Larger text" })).toBeChecked();
  await page.goto("/library");
  await page.getByRole("button", { name: "Sleep", exact: true }).click();
  await expect(page.getByRole("button", { name: /Box Breathing/ })).toHaveCount(0);
  await page.getByRole("button", { name: /Soft Rain/ }).click();
  await expect(page.getByRole("heading", { name: "Soft Rain" })).toBeVisible();
  await page.getByRole("button", { name: "Start activity" }).click();
  await expect(page.getByRole("button", { name: "Stop activity" })).toBeVisible();
  for (const route of ["insights", "settings", "profile", "reflect", "you"]) {
    await page.goto("/" + route);
    await expect(page.locator("main h1")).toBeVisible();
    await expect(exit).toBeVisible();
  }
  await page.goto("/");
  await page.getByRole("button", { name: "Calm", exact: true }).click();
  await page.getByRole("button", { name: "Show suggestions" }).click();
  await expect(page.getByRole("heading", { name: "Your suggestions" })).toBeVisible();
  await page.getByRole("button", { name: "Pick one for me" }).click();
  await expect(page.getByRole("button", { name: "Pick another" })).toBeVisible();
  await page.getByText("What to expect").first().click();
  await page.getByRole("button", { name: "Start", exact: true }).first().click();
  await expect(page.getByRole("button", { name: "Stop activity" })).toBeVisible();
  expect(await page.evaluate(() => !!sessionStorage.getItem('mindhaven-suggestions-v1'))).toBe(true);
  await exit.click();
  await expect(page.getByRole("button", { name: "Try demo" })).toBeVisible();
  expect(await page.evaluate(() => sessionStorage.getItem('mindhaven-suggestions-v1'))).toBeNull();
  await page.goto("/auth/login");
  await page.getByRole("button", { name: "Try demo" }).click();
  await expect(exit).toBeVisible();
  await page.goto("/mood");
  await expect(page.getByText("A quiet morning walk.")).toBeVisible();
  await expect(page.getByText("Demo test note")).toHaveCount(0);
  expect(leaks).toEqual([]);
  expect(errors).toEqual([]);
});
