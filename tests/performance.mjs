import { chromium } from "playwright-core";
import lighthouse from "lighthouse";
import { mkdir, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import { once } from "node:events";

const url = process.env.BASE_URL || "http://127.0.0.1:3000";

// Linux headless shell does not reliably write a DevToolsActivePort file.
// Let the OS assign a free loopback port before starting each fresh browser.
async function debuggingPort() {
  const server = createServer();
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const { port } = server.address();
  await new Promise((resolve) => server.close(resolve));
  return port;
}

async function audit(run) {
  const port = await debuggingPort();
  const browser = await chromium.launch({
    args: [`--remote-debugging-port=${port}`],
    timeout: 20000,
  });
  try {
    const { lhr, report } = await lighthouse(url, {
      port,
      output: "html",
      onlyCategories: ["performance", "accessibility"],
      logLevel: "error",
    });
    if (lhr.runtimeError) throw Error(lhr.runtimeError.message);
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
    await writeFile(`performance-results/lighthouse-${run}.html`, report);
    console.log("Run", run, metrics);
    if (!Object.values(metrics).every(Number.isFinite)) throw Error("Missing Lighthouse metrics");
    return metrics;
  } finally {
    await browser.close();
  }
}
await mkdir("performance-results", { recursive: true });
const runs = [];
for (let run = 1; run <= 3; run++) runs.push(await audit(run));
const values = (key) => runs.map((run) => run[key]);
const median = (key) => values(key).sort((a, b) => a - b)[1];
const metrics = {
  lcp: median("lcp"),
  cls: median("cls"),
  js: Math.max(...values("js")),
  performance: median("performance"),
  accessibility: Math.min(...values("accessibility")),
};
console.log("Budget results", metrics);
await writeFile("performance-results/landing.json", JSON.stringify({ ...metrics, runs }, null, 2));
if (
  metrics.lcp > 2500 ||
  metrics.cls > 0.05 ||
  metrics.js > 150000 ||
  metrics.performance < 0.9 ||
  metrics.accessibility < 0.95
) {
  throw Error(
    "Landing page regression. See performance-results/landing.json and the three Lighthouse reports."
  );
}
