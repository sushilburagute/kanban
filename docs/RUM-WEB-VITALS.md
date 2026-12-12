# Performance checks

Run a production build on loopback. Set `BASE_URL` to that URL, then run `yarn bench` and `yarn perf` separately on an idle machine. Reports are written under `performance-results/` and uploaded by the checks workflow.

## What the tests measure

| Signal | Product goal | Automated check |
| --- | --- | --- |
| Landing JavaScript | 150,000 bytes or less | Sum of Lighthouse script transfer sizes |
| Largest contentful paint | Under 1.5 seconds | Lighthouse regression ceiling of 2.5 seconds |
| Cumulative layout shift | Under 0.05 | Lighthouse ceiling of 0.05 |
| Interaction to next paint | Under 150 ms | No field collection |
| Board load | Responsive at 1,000 cards | Reload to first card under 5 seconds with fewer than 300 mounted |
| Search | Find cards outside the mounted window | Five queries, each under 1.5 seconds including automation |
| Drag | 60 FPS | RequestAnimationFrame cadence during a cross-column move, with placement checked |

Each audit starts with a fresh Chromium profile. The check uses the median LCP, CLS and performance score across three runs. Every run must meet the JavaScript and accessibility budgets. The workflow saves all three HTML reports and the individual and aggregate metrics in `landing.json`.

Lighthouse also gates minimum scores of 90 for performance and 95 for accessibility. Axe scans selected rendered routes in Chromium. Neither check proves complete accessibility.

## Interpreting results

Compare repeated trials on the same browser, machine and power profile. A long automation sample can include scheduling delays. Examine the trace and repro on an otherwise idle machine before changing the rendering strategy. The board benchmark uses reduced motion. It does not model scrolling a fully expanded board, a physical touchscreen or a low-memory phone.

There is no remote RUM collector. The optional local action counter records totals only. Search timings and drag cadence are lab signals and cannot be reported as observed field INP.
