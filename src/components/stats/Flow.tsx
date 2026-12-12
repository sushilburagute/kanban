import { dayLabel, type summarizeFlow } from "@/lib/workspace-overview";

function duration(ms: number) {
  if (ms < 60_000) return "Under 1 min";
  if (ms < 3_600_000) return Math.round(ms / 60_000) + " min";
  if (ms < 86_400_000) return (ms / 3_600_000).toFixed(1) + " h";
  return (ms / 86_400_000).toFixed(1) + " d";
}

export function Flow({ completions, visits }: ReturnType<typeof summarizeFlow>) {
  const max = Math.max(1, ...completions.map(([, count]) => count));
  const total = completions.reduce((sum, [, count]) => sum + count, 0);

  return (
    <section className="grid gap-4 lg:grid-cols-2">
      <div className="rounded-xl border bg-card p-5">
        <h2 className="text-lg font-semibold">Weekly throughput</h2>
        <p className="text-sm text-muted-foreground">
          {total} {total === 1 ? "completion" : "completions"} in the past seven days
        </p>
        <ol className="mt-4 flex h-36 justify-around gap-1">
          {completions.map(([day, count]) => (
            <li key={day} className="flex flex-1 flex-col items-center justify-end gap-2">
              <span className="text-sm font-medium tabular-nums">{count}</span>
              <span
                aria-hidden
                style={{ height: Math.max(2, (count / max) * 90) }}
                className="w-3/5 max-w-12 rounded-t-md bg-brand"
              />
              <time dateTime={day} title={day} className="text-xs text-muted-foreground">
                {dayLabel(day, { weekday: "short" })}
              </time>
            </li>
          ))}
        </ol>
        <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
          Counts recorded changes from open to done on existing cards, including archived cards and
          repeat completions.
        </p>
      </div>
      <div className="min-w-0 rounded-xl border bg-card p-5">
        <h2 className="text-lg font-semibold">Time in column</h2>
        <p className="text-sm text-muted-foreground">
          Average elapsed time before leaving each column
        </p>
        {!visits.length ? (
          <p className="mt-8 text-sm text-muted-foreground">
            Move a card between columns to record its first visit.
          </p>
        ) : (
          <div className="mt-4 max-h-48 overflow-auto">
            <table className="w-full text-left text-sm">
              <thead className="sticky top-0 bg-card text-xs text-muted-foreground">
                <tr>
                  <th>Column</th>
                  <th className="text-right">Visits</th>
                  <th className="text-right">Average</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {visits.map(({ board, column, averageMs, count }, i) => (
                  <tr key={i}>
                    <td className="py-2 pr-2 [overflow-wrap:anywhere]">
                      {column}
                      <span className="block text-xs text-muted-foreground">{board}</span>
                    </td>
                    <td className="text-right tabular-nums">{count}</td>
                    <td className="whitespace-nowrap pl-2 text-right tabular-nums">
                      {duration(averageMs)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
          For cards created before tracking began, the first visit starts at the card’s creation
          date.
        </p>
      </div>
    </section>
  );
}
