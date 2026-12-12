import { test, expect } from "@playwright/test";

test.use({ serviceWorkers: "allow" });
test("installed shell works offline including the card editor", async ({
  page,
  context,
  browserName,
}) => {
  test.skip(browserName !== "chromium", "Chromium service worker test");
  await page.goto("/");
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.goto("/boards");
  await page
    .getByRole("main")
    .getByRole("button", { name: /create/i })
    .first()
    .click();
  await page.locator("#board-name").fill("Offline test");
  await page.locator("#board-seed").check();
  await page.getByRole("dialog").getByRole("button", { name: "Create board" }).click();
  await page.waitForURL("**/boards/*");
  await page.getByText("Take the quick tour", { exact: true }).first().waitFor();
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByText("Take the quick tour", { exact: true }).first()).toBeVisible();
  await page.getByText("Take the quick tour", { exact: true }).first().click();
  await page.locator("#task-title").fill("Offline edit");
  await page.locator("#task-description").fill("**Offline preview**");
  await page.getByRole("button", { name: "Preview Markdown" }).click();
  await expect(page.getByRole("dialog").locator("strong")).toContainText("Offline preview");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Offline edit", { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByText("Offline edit", { exact: true })).toBeVisible();
  await page.goto("/settings");
  await expect(page.getByRole("button", { name: "Export backup" })).toBeVisible();
});
