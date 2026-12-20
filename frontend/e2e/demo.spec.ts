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

  const other = await context.newPage();
  await other.goto("/talk");
  await expect(other.getByRole("heading", { name: "Log in to talk with MindHaven" })).toBeVisible();
  await other.close();

  await page.goto("/mood");
  await page.getByRole("button", { name: /^happy$/i }).click();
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
  await page.goto("/library");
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
  await page.getByRole("button", { name: "Start", exact: true }).first().click();
  await expect(page.getByRole("button", { name: "Stop activity" })).toBeVisible();
  await exit.click();
  await expect(page.getByRole("button", { name: "Try demo" })).toBeVisible();
  await page.goto("/auth/login");
  await page.getByRole("button", { name: "Try demo" }).click();
  await expect(exit).toBeVisible();
  await page.goto("/mood");
  await expect(page.getByText("A quiet morning walk.")).toBeVisible();
  await expect(page.getByText("Demo test note")).toHaveCount(0);
  expect(leaks).toEqual([]);
  expect(errors).toEqual([]);
});
