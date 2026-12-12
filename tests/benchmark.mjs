import { chromium } from "playwright-core";
import { mkdir, writeFile } from "node:fs/promises";
import assert from "node:assert/strict";

const baseURL = process.env.BASE_URL || "http://127.0.0.1:3000";
const browser = await chromium.launch();
try {
  const page = await browser.newPage({
    baseURL,
    serviceWorkers: "block",
    reducedMotion: "reduce",
    viewport: { width: 1440, height: 900 },
  });
  await page.goto("/settings");
  const data = {
    app: "kanban",
    version: 1,
    boards: [
      {
        id: "benchmark",
        name: "Benchmark",
        tasks: Array.from({ length: 1000 }, (_, i) => ({
          id: "card-" + i,
          title: "Benchmark task " + i,
          columnId: ["Todo", "InProgress", "Done"][i % 3],
          order: Math.floor(i / 3),
          priority: "medium",
          labels: ["work"],
          description: "Card rendering benchmark",
        })),
      },
    ],
  };
  await page.locator("input[type=file]").setInputFiles({
    name: "benchmark.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(data)),
  });
  await page.getByRole("button", { name: "Import and replace" }).click();
  const first = page.getByText("Benchmark task 0", { exact: true }).first();
  await first.waitFor();
  const start = performance.now();
  await page.reload();
  await first.waitFor();
  const loadMs = Math.round(performance.now() - start);
  const rendered = await page.locator("article").count();
  const search = page.getByRole("searchbox").first();
  const samples = [];
  for (const i of [999, 801, 698, 920, 778]) {
    const t = performance.now();
    await search.fill("Benchmark task " + i);
    await page
      .getByText("Benchmark task " + i, { exact: true })
      .first()
      .waitFor();
    await page.evaluate(
      () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(null))))
    );
    samples.push(Math.round(performance.now() - t));
    await search.clear();
    await first.waitFor();
  }
  const from = await first.boundingBox();
  const to = await page.getByText("Benchmark task 1", { exact: true }).first().boundingBox();
  await page.mouse.move(from.x + 12, from.y + 12);
  await page.mouse.down();
  await page.evaluate(() => {
    window.framesDuringDrag = [];
    window.running = true;
    function tick(time) {
      window.framesDuringDrag.push(time);
      if (window.running) requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  });
  for (let i = 1; i <= 40; i++) {
    await page.mouse.move(from.x + 12 + ((to.x - from.x) * i) / 40, to.y + 12);
    await page.waitForTimeout(12);
  }
  await page.mouse.up();
  const frames = await page.evaluate(() => {
    window.running = false;
    return window.framesDuringDrag;
  });
  await page
    .getByRole("region", { name: "In progress column" })
    .getByText("Benchmark task 0", { exact: true })
    .waitFor();
  const metrics = {
    loadMs,
    rendered,
    searchMs: samples,
    dragFps: Math.round((1000 * (frames.length - 1)) / (frames.at(-1) - frames[0])),
  };
  console.log(metrics);
  await mkdir("performance-results", { recursive: true });
  await writeFile("performance-results/board.json", JSON.stringify(metrics, null, 2));
  assert.ok(
    loadMs < 5000 && Math.max(...samples) < 1500 && rendered > 0 && rendered < 300,
    "Large board regression"
  );
} finally {
  await browser.close();
}
