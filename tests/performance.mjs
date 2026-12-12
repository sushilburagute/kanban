import { chromium } from "playwright-core";
import lighthouse from "lighthouse";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const url = process.env.BASE_URL || "http://127.0.0.1:3000";
const dir = await mkdtemp(join(tmpdir(), "kanban-lh-"));
let context;
try {
  // Playwright manages Chromium startup, early exits and process cleanup.
  // The ephemeral port is local to this profile and avoids runner collisions.
  context = await chromium.launchPersistentContext(dir, {
    args: ["--remote-debugging-port=0"],
    timeout: 20000,
  });
  const endpoint = await readFile(join(dir, "DevToolsActivePort"), "utf8");
  const port = Number(endpoint.split("\n")[0]);
  const { lhr, report } = await lighthouse(url, {
    port,
    output: "html",
    onlyCategories: ["performance", "accessibility"],
    logLevel: "error",
  });
  const audits = lhr.audits;
  const metrics = {
    lcp: Math.round(audits["largest-contentful-paint"].numericValue),
    cls: audits["cumulative-layout-shift"].numericValue,
    js: audits["network-requests"].details.items
      .filter((x) => x.resourceType === "Script")
      .reduce((n, x) => n + x.transferSize, 0),
    performance: lhr.categories.performance.score,
    accessibility: lhr.categories.accessibility.score,
  };
  console.log(metrics);
  await mkdir("performance-results", { recursive: true });
  await writeFile("performance-results/lighthouse.html", report);
  await writeFile("performance-results/landing.json", JSON.stringify(metrics, null, 2));
  if (
    metrics.lcp > 2500 ||
    metrics.cls > 0.05 ||
    metrics.js > 150000 ||
    metrics.performance < 0.9 ||
    metrics.accessibility < 0.95
  ) {
    throw Error("Landing page regression. See performance-results/lighthouse.html");
  }
} finally {
  await context?.close();
  await rm(dir, { recursive: true, force: true, maxRetries: 4, retryDelay: 250 });
}
