// No remote analytics or persistent event history. Only anonymous totals
// are retained on this device, and only while the user opts in.
const enabled = "kanban.metrics.enabled";
const counts = "kanban.metrics.counts";

export function metricsEnabled() {
  try {
    return localStorage.getItem(enabled) === "yes";
  } catch {
    return false;
  }
}

export function setMetrics(value: boolean) {
  localStorage.setItem(enabled, value ? "yes" : "no");
  if (!value) localStorage.removeItem(counts);
}

export function readMetrics(): Record<string, number> {
  return JSON.parse(localStorage.getItem(counts) ?? "{}");
}

export function trackEvent(action: string) {
  if (typeof window === "undefined" || !metricsEnabled()) return;
  try {
    const totals = readMetrics();
    totals[action] = (totals[action] || 0) + 1;
    localStorage.setItem(counts, JSON.stringify(totals));
  } catch {
    // Optional counts never block an edit.
  }
}
