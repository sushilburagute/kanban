import { chromium } from "playwright-core";
import lighthouse from "lighthouse";
import { mkdir, writeFile } from "node:fs/promises";
import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { once } from "node:events";

const url = process.env.BASE_URL || "http://127.0.0.1:3000";
const dir = await mkdtemp(join(tmpdir(), "kanban-lh-"));
const chrome = spawn(
  chromium.executablePath(),
  [
    "--headless",
    "--no-first-run",
    "--disable-extensions",
    "--remote-debugging-port=0",
    "--user-data-dir=" + dir,
  ],
  { windowsHide: true }
);
try {
  const port = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(Error("Chrome startup timed out")), 20000);
    chrome.stderr.on("data", (data) => {
      const match = /DevTools listening on ws:\/\/[^:]+:(\d+)/.exec(data.toString());
      if (match) {
        clearTimeout(timer);
        resolve(Number(match[1]));
      }
    });
    chrome.on("error", reject);
  });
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
  if (chrome.exitCode === null && chrome.pid) {
    const exited = once(chrome, "exit");
    chrome.kill();
    await exited;
  }
  await rm(dir, { recursive: true, force: true, maxRetries: 4, retryDelay: 250 });
}
