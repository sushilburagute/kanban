import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const baseURL = process.env.BASE_URL || "http://localhost:3000";
const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || (process.env.CI ? undefined : "chrome"),
});
try {
  const errors = [];
  for (const width of [1440, 390, 320]) {
    const page = await browser.newPage({
      baseURL,
      viewport: { width, height: width > 800 ? 900 : 844 },
      reducedMotion: width === 390 ? "reduce" : "no-preference",
      serviceWorkers: "block",
    });
    page.setDefaultTimeout(8000);
    page.on("pageerror", (error) => errors.push(error.message));
    await page.route("**/*", (route) =>
      new URL(route.request().url()).origin === new URL(baseURL).origin
        ? route.continue()
        : route.abort()
    );
    if (width === 320) await page.addInitScript(() => localStorage.setItem("theme", "dark"));
    await page.goto("/");
    await page.evaluate(() => document.fonts.ready);
    if (process.env.SCREENSHOTS)
      await page.screenshot({ path: ".next/home-" + width + ".png", fullPage: true });
    const info = await page.evaluate(async () => ({
      width: document.documentElement.scrollWidth,
      databases: (await indexedDB.databases()).length,
      scriptBytes: performance
        .getEntriesByType("resource")
        .filter((entry) => entry.name.includes("/_next/") && entry.name.endsWith(".js"))
        .reduce((sum, entry) => sum + entry.encodedBodySize, 0),
    }));
    console.log(info);
    assert.equal(info.width, width);
    assert.equal(info.databases, 0);
    await page.getByRole("button", { name: "Move to Done", exact: true }).click();
    await page.getByRole("button", { name: "Reopen card" }).click();
    await page.getByText("Scout the pass \u00b7 To do").waitFor();
    await page.getByRole("button", { name: "Next card" }).click();
    await page.getByText("Set up camp \u00b7 Done").waitFor();
    await page.getByRole("button", { name: "Previous card" }).click();
    await page.getByText("Scout the pass \u00b7 To do").waitFor();
    await page.getByRole("button", { name: "Toggle theme" }).click();
    await page.locator(width === 320 ? "html.light" : "html.dark").waitFor();
    if (process.env.SCREENSHOTS)
      await page.screenshot({ path: ".next/alternate-" + width + ".png", fullPage: true });
    if (width === 320) {
      await page.addInitScript(() =>
        Object.defineProperty(window, "indexedDB", { value: undefined })
      );
      await page.goto("/boards");
      await page.getByText("Cannot read this workspace").waitFor();
    } else {
      await page.getByRole("link", { name: "Open my boards" }).click();
      await page
        .getByRole("main")
        .getByRole("button", { name: /create/i })
        .first()
        .click();
      await page.locator("#board-name").fill("Smoke board");
      await page.locator("#board-seed").check();
      await page.getByRole("dialog").getByRole("button", { name: "Create board" }).click();
      await page.getByText("Take the quick tour").first().waitFor();
      await page.reload();
      await page.getByText("Take the quick tour").first().waitFor();
      await page.getByRole("searchbox").fill("Drag this card");
      await page.getByText("Showing 1 of 6", { exact: false }).waitFor();
      await page.getByLabel("Filter by due date").selectOption("none");
      await page.getByText("Showing 0 of 6", { exact: false }).waitFor();
      await page.goto("/settings");
      const download = page.waitForEvent("download");
      await page.getByRole("button", { name: /Export backup/i }).click();
      const file = await (await download).path();
      await page.locator('input[type="file"]').setInputFiles(file);
      await page.getByRole("button", { name: /Import and replace/i }).click();
      await page.getByText("Take the quick tour").first().waitFor();
    }
    await page.close();
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
