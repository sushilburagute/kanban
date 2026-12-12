import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

async function seed(page: Page) {
  await page.goto("/boards");
  await page
    .getByRole("main")
    .getByRole("button", { name: /create/i })
    .first()
    .click();
  await page.locator("#board-name").fill("Drafts");
  await page.locator("#board-seed").check();
  await page.getByRole("dialog").getByRole("button", { name: "Create board" }).click();
  await expect(page.getByText("Take the quick tour", { exact: true }).first()).toBeVisible();
  await page.waitForURL("**/boards/*");
}

async function add(page: Page, title: string) {
  await page.keyboard.press("n");
  await page.locator("#task-title").fill(title);
  await page.getByRole("dialog").getByRole("button", { name: "Add card", exact: true }).click();
  await expect(page.getByText(title, { exact: true }).first()).toBeVisible();
}

test("edits from a second tab preserve the first tab's new card", async ({ page, context }) => {
  await seed(page);
  const second = await context.newPage();
  await second.goto(page.url());
  await expect(second.getByText("Take the quick tour", { exact: true }).first()).toBeVisible();
  await add(page, "First tab note");
  await expect(second.getByText("First tab note", { exact: true })).toBeVisible();
  await add(second, "Second tab note");
  await expect(page.getByText("Second tab note", { exact: true })).toBeVisible();
  await page.reload();
  for (const title of ["First tab note", "Second tab note"])
    await expect(page.getByText(title, { exact: true })).toBeVisible();
});

test("command palette finds a task from another page", async ({ page }) => {
  await seed(page);
  await page.goto("/today");
  await page.keyboard.press("Control+k");
  const field = page.getByRole("dialog").locator("input").first();
  await field.fill("Take the quick tour");
  await page.getByRole("dialog").getByText("Take the quick tour", { exact: true }).first().click();
  await expect(page.locator("#task-title")).toHaveValue("Take the quick tour");
});

test("keyboard undo and redo", async ({ page }) => {
  await seed(page);
  await add(page, "Review changes");
  await page.keyboard.press("Control+z");
  await expect(page.getByText("Review changes", { exact: true })).toHaveCount(0);
  await page.keyboard.press("Control+Shift+z");
  await expect(page.getByText("Review changes", { exact: true })).toBeVisible();
});

test("unavailable storage pauses editing", async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(window, "indexedDB", { value: undefined }));
  await page.goto("/boards");
  await expect(page.getByRole("alert").filter({ hasText: "Cannot read" })).toBeVisible();
});

test("mobile navigation and portable imports", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await seed(page);
  await page.goto("/settings");
  await page.locator("input[type=file]").setInputFiles({
    name: "trails.md",
    mimeType: "text/markdown",
    buffer: Buffer.from("# Hiking\n- [ ] Check weather"),
  });
  await page.getByRole("button", { name: "Add boards", exact: true }).click();
  await expect(page.getByText("Check weather", { exact: true })).toBeVisible();
  await expect(page.locator("body")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});

test("axe checks the landing page, board and workspace views", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "Run axe once in Chromium");
  test.setTimeout(90000);
  await seed(page);
  const board = page.url();
  for (const path of [board, "/", "/today", "/calendar", "/stats", "/history", "/settings"]) {
    await page.goto(path);
    await page.locator("main").first().waitFor();
    if (path === board)
      await page.getByText("Take the quick tour", { exact: true }).first().waitFor();
    await page.evaluate(() => document.fonts.ready);
    const result = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    expect
      .soft(
        result.violations.map((v) => [
          v.id,
          v.nodes.slice(0, 2).map((n) => [n.target, n.failureSummary]),
        ]),
        path
      )
      .toEqual([]);
  }
});

test("pointer drag moves a card and persists its new column", async ({ page }) => {
  await seed(page);
  const title = "Take the quick tour";
  const source = page.getByRole("button", { name: "Drag " + title, exact: true });
  const target = page.getByRole("button", { name: "Drag this card", exact: true });
  await source.scrollIntoViewIfNeeded();
  const start = await source.boundingBox();
  const end = await target.boundingBox();
  if (!start || !end) throw new Error("Missing drag targets");
  await page.mouse.move(start.x + 5, start.y + 5);
  await page.mouse.down();
  await page.mouse.move(end.x + end.width / 2, end.y + end.height / 2, { steps: 24 });
  await page.mouse.up();
  const moved = page
    .getByRole("region", { name: "In progress column" })
    .getByText(title, { exact: true });
  await expect(moved).toBeVisible();
  await page.reload();
  await expect(moved).toBeVisible();
});

test("checklist survives reload, archive and undo", async ({ page }) => {
  await seed(page);
  const card = page.getByRole("button", { name: "Take the quick tour", exact: true });
  await card.click();
  await page.getByLabel("New subtask").fill("One step");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.locator("article").filter({ has: card })).toContainText("0/1");
  await page.reload();
  await card.click();
  await expect(page.getByLabel("Complete One step")).toBeVisible();
  await page.getByRole("dialog").getByRole("button", { name: "Archive" }).click();
  await expect(card).toHaveCount(0);
  await page.keyboard.press("Control+z");
  await expect(card).toBeVisible();
});
