import { member } from "./authFixture";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import AxeBuilder from "@axe-core/playwright";
import { test, expect, type Page } from "@playwright/test";

const sessionId = "0a000000-0000-4000-8000-000000000001";
const priorId = "0a000000-0000-4000-8000-000000000002";
const dates = { created_at: "2026-12-02T18:00:00Z", updated_at: "2026-12-02T18:05:00Z" };
const sessions = [
  { id: priorId, session_title: "Late evening check-in", preview: "Taking the day one step at a time.", ...dates },
  { id: sessionId, session_title: "A slower morning", preview: "Finding time to pause.", ...dates },
];
const assistant = "We can take this slowly. What is on your mind right now?";
const draft = "My mind won’t slow down today.";

async function mockTalk(page: Page, hasContact = true, largeText = false, support = false) {
  let contact = hasContact;
  let granted = false;
  let sends = 0;
  const savedChoices: boolean[] = [];
  const requests: string[] = [];
  await member(page, "talk-fixture", "Maya Example");
  await page.route("http://localhost:8788/api/**", route => {
    const headers = { "access-control-allow-origin": "*", "access-control-allow-headers": "authorization, content-type", "access-control-allow-methods": "GET, POST, PUT, DELETE, OPTIONS" };
    const request = route.request();
    const method = request.method();
    if (method === "OPTIONS") return route.fulfill({ status: 204, headers });
    const path = new URL(request.url()).pathname;
    if (path === "/api/auth/me") return route.fallback();
    requests.push(method + " " + path);
    if (path === "/api/profile") return route.fulfill({ headers, json: { full_name: "Maya Example" } });
    if (path.endsWith("/preferences")) return route.fulfill({ headers, json: { data: { accessibility: { reduceMotion: true, largeText } } } });
    if (path.includes("/emergency/check/")) return route.fulfill({ headers, json: { hasEmergencyContact: contact } });
    if (path === "/api/emergency/save") {
      savedChoices.push(request.postDataJSON().notifyEnabled);
      contact = true;
      return route.fulfill({ headers, json: { success: true } });
    }
    if (path === "/api/me/consents") {
      if (method === "POST") granted = request.postDataJSON().granted;
      return route.fulfill({ headers, json: { data: method === "POST" ? { purpose: "voice_processing", granted } : [{ purpose: "voice_processing", granted }] } });
    }
    if (path === "/api/chat/sessions") {
      return route.fulfill({ headers, json: { data: method === "POST" ? { id: sessionId } : { sessions } } });
    }
    if (path.endsWith("/messages")) return route.fulfill({ headers, json: { data: { messages: [
      { id: "existing-message", content: "I wanted to talk through today.", role: "user", created_at: dates.created_at },
      { id: "existing-answer", content: assistant, role: "assistant", created_at: dates.updated_at },
    ] } } });
    if (method === "DELETE" && path.startsWith("/api/chat/sessions/")) return route.fulfill({ headers, json: { success: true } });
    if (path === "/api/chat/message/stream") {
      sends++;
      const raw = 'event: token\ndata: {"text":"We can take this slowly."}\n\n';
      const done = !support && sends === 1 ? "" : 'event: done\ndata: ' + JSON.stringify({
        userMessage: { id: "saved-message" }, aiResponse: { id: "saved-reply", message: assistant, metadata: { showSupport: support } },
      }) + "\n\n";
      return route.fulfill({ headers, contentType: "text/event-stream", body: (support ? 'event: support\ndata: {}\n\n' : raw) + done });
    }
    return route.fulfill({ headers, json: { data: [] } });
  });
  return { sends: () => sends, calls: requests, savedChoices };
}

async function access(page: Page) {
  await page.evaluate(() => document.fonts.ready);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(page.viewportSize()?.width);
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations.filter(issue => issue.impact === "serious" || issue.impact === "critical")
    .map(issue => ({ id: issue.id, nodes: issue.nodes.map(node => node.target) }))).toEqual([]);
}

async function capture(page: Page, name: string, project: string) {
  const path = process.env.PLAYWRIGHT_TALK_SCREENSHOT_DIR;
  if (!path) return;
  await mkdir(path, { recursive: true });
  await page.screenshot({ path: join(path, "app-" + name + "-" + project + ".png"), animations: "disabled", fullPage: true });
}

test("Talk empty, retry without resend, streaming transcript and conversation archive", async ({ page }, testInfo) => {
  const applicationErrors: string[] = [];
  page.on("console", message => {
    if (message.type() === "error" && !message.text().startsWith("Failed to load resource:")) {
      applicationErrors.push(message.text());
    }
  });
  const fixture = await mockTalk(page);
  await page.goto("/talk");
  await expect(page.getByRole("heading", { name: "Talk with MindHaven" })).toBeVisible();
  await expect(page.getByText("MindHaven is an AI companion, not a therapist.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Text", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("heading", { name: "Nothing started yet" })).toBeVisible();
  await access(page);
  await capture(page, "empty", testInfo.project.name);

  const input = page.getByRole("textbox", { name: "Message", exact: true });
  await page.getByRole("button", { name: "Talk through today" }).click();
  await expect(input).toHaveValue("Talk through today");
  await input.fill(draft);
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Message not sent — Retry" })).toBeVisible();
  await expect(input).toHaveValue(draft);
  expect(fixture.sends()).toBe(1);
  await page.getByRole("button", { name: "Retry", exact: true }).click();
  await expect(page.getByText(assistant)).toBeVisible();
  await expect(input).toHaveValue("");
  expect(applicationErrors).toEqual([]);
  expect(fixture.sends()).toBe(2);
  await access(page);
  await capture(page, "conversation", testInfo.project.name);

  if (page.viewportSize()!.width < 1024) await page.getByRole("button", { name: "Past conversations" }).click();
  const search = page.getByRole("searchbox", { name: "Search conversations" });
  await expect(search).toBeVisible();
  await expect(page.getByRole("button", { name: /Late evening check-in/ }).first()).toBeVisible();
  await access(page);
  await capture(page, "past", testInfo.project.name);
  await search.fill("late");
  await expect(page.getByRole("button", { name: /^A slower morning/ })).toHaveCount(0);
  await page.getByRole("button", { name: /^Late evening check-in/ }).click();
  await expect(page).toHaveURL(new RegExp("sessionId=" + priorId + "$"));
  await expect(page.getByText("I wanted to talk through today.")).toBeVisible();

  if (page.viewportSize()!.width < 1024) await page.getByRole("button", { name: "Past conversations" }).click();
  await page.getByRole("button", { name: "Options for Late evening check-in" }).click();
  await page.getByRole("button", { name: "Delete conversation", exact: true }).click();
  const deleteDialog = page.getByRole("dialog", { name: "Delete conversation?" });
  await expect(deleteDialog).toBeVisible();
  await deleteDialog.getByRole("button", { name: "Delete conversation" }).click();
  await expect(deleteDialog).toBeHidden();
  expect(fixture.calls).toContain("DELETE /api/chat/sessions/" + priorId);
});

test("voice consent traps focus, supports Escape and saves before microphone access", async ({ page }, testInfo) => {
  const { calls } = await mockTalk(page);
  await page.addInitScript(() => {
    Object.defineProperty(navigator.mediaDevices, "getUserMedia", { value: async () => {
      document.documentElement.dataset.microphoneAttempted = "true";
      throw new DOMException("Fixture", "NotAllowedError");
    } });
  });
  await page.goto("/talk");
  await page.getByRole("button", { name: "Voice", exact: true }).click();
  const mic = page.getByRole("button", { name: "Start recording" });
  await mic.click();
  const dialog = page.getByRole("dialog", { name: "Allow voice processing?" });
  await expect(dialog).toBeVisible();
  await expect(page.getByRole("button", { name: "Voice", exact: true })).toBeHidden();
  await access(page);
  await capture(page, "voice-consent", testInfo.project.name);
  for (let i = 0; i < 5; i++) {
    await page.keyboard.press("Tab");
    await expect(dialog.locator(":focus")).toHaveCount(1);
  }
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(mic).toBeFocused();
  await expect(page.locator("html")).not.toHaveAttribute("data-microphone-attempted", "true");
  await mic.click();
  await dialog.getByRole("button", { name: "Not now" }).click();
  await expect(dialog).toBeHidden();
  await expect(mic).toBeFocused();
  await mic.click();
  await dialog.getByRole("button", { name: "Allow", exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("data-microphone-attempted", "true");
  expect(calls.filter(call => call === "POST /api/me/consents")).toHaveLength(1);
  await expect(page.getByRole("button", { name: "Voice", exact: true })).toHaveAttribute("aria-pressed", "true");
});

test("emergency contact defaults off, and the composer can retry the retained draft", async ({ page }, testInfo) => {
  const { savedChoices, calls } = await mockTalk(page, false);
  await page.goto("/talk");
  const gate = page.getByRole("dialog", { name: "Add an emergency contact" });
  await expect(gate).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(gate).toBeHidden();
  const input = page.getByRole("textbox", { name: "Message", exact: true });
  await input.fill(draft);
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await gate.getByRole("button", { name: "Add contact", exact: true }).click();
  const optIn = gate.getByRole("checkbox", { name: /if MindHaven notices I may be struggling/ });
  await expect(optIn).not.toBeChecked();
  await access(page);
  await capture(page, "emergency-contact", testInfo.project.name);
  await gate.getByRole("textbox", { name: "Contact name" }).fill("Jordan");
  await gate.getByRole("textbox", { name: "Contact email" }).fill(["contact", "example.invalid"].join("@"));
  await expect(optIn).toHaveAccessibleName("Email Jordan if MindHaven notices I may be struggling");
  await expect(optIn).not.toBeChecked();
  await gate.getByRole("button", { name: "Save contact" }).click();
  await expect(gate).toBeHidden();
  expect(savedChoices).toEqual([false]);
  expect(calls).not.toContain("PUT /api/emergency/notifications");
  expect(calls).not.toContain("POST /api/chat/message/stream");
  await expect(input).toHaveValue(draft);
});

test("legacy routes preserve resume links and app load clears unscoped analyses", async ({ page }) => {
  await mockTalk(page, true, true);
  if (page.viewportSize()!.width === 360) await page.setViewportSize({ width: 320, height: 900 });
  await page.addInitScript(() => {
    if (!localStorage.getItem("fixture-initialized")) {
      localStorage.setItem("emotion-ai-storage", JSON.stringify({ state: { history: [{ transcript: "fixture" }] } }));
      localStorage.setItem("fixture-initialized", "true");
    }
  });
  for (const path of ["/chat", "/history", "/text", "/voice", "/multimodal"]) {
    await page.goto(path + "?sessionId=" + priorId);
    await expect(page).toHaveURL(new RegExp("/talk\\?sessionId=" + priorId + "$"));
    await expect(page.getByText("I wanted to talk through today.")).toBeVisible();
  }
  await expect.poll(() => page.evaluate(() => localStorage.getItem("emotion-ai-storage"))).toBeNull();
  await expect(page.locator("html")).toHaveAttribute("data-large-text", "true");
  await expect(page.locator("html")).toHaveAttribute("data-reduce-motion", "true");
  await access(page);
  if (page.viewportSize()!.width === 320) {
    await page.getByRole("button", { name: "Voice", exact: true }).click();
    await expect(page.getByRole("button", { name: "Start recording" })).toBeVisible();
    await access(page);
    await page.getByRole("button", { name: "Past conversations" }).click();
    await access(page);
  }
});

test("Talk places focused support before a flagged reply", async ({ page }) => {
  await mockTalk(page, true, false, true);
  await page.goto("/talk");
  await page.getByRole("textbox", { name: "Message", exact: true }).fill("overwhelmed");
  await page.getByRole("button", { name: "Send", exact: true }).click();
  const log = page.getByRole("log");
  await expect(log.getByText(assistant)).toBeVisible();
  await expect(log.getByRole("heading").first()).toBeFocused();
  await expect(log.locator('a[href^="tel:"]').first()).toBeVisible();
  expect(await log.evaluate(node => node.querySelector('a')!.compareDocumentPosition(node.lastElementChild!) & Node.DOCUMENT_POSITION_FOLLOWING)).toBeTruthy();
});
