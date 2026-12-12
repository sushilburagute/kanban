"use client";

import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Agenda, BoardPicker, Overview } from "@/components/overview/Agenda";
import { Button } from "@/components/ui/button";
import { useOverview, useToday } from "@/hooks/use-overview";
import { dayLabel, monthGrid, type CardRow } from "@/lib/workspace-overview";
import { cn } from "@/lib/utils";

export default function CalendarPage() {
  const { rows, boards, ready } = useOverview();
  const [filter, setFilter] = useState("");
  const board = boards.find(({ id }) => id === filter);
  const today = useToday();
  const [selected, setSelected] = useState("");
  const day = selected || today;
  const days = monthGrid(day);
  const schedule = useMemo(() => {
    const grouped = new Map<string, CardRow[]>();
    for (const row of rows) {
      if (!row.day || row.done || (board && row.board !== board)) continue;
      const bucket = grouped.get(row.day) ?? [];
      bucket.push(row);
      grouped.set(row.day, bucket);
    }
    return grouped;
  }, [rows, board]);

  function moveMonth(offset: number) {
    const date = new Date(day);
    date.setUTCMonth(date.getUTCMonth() + offset, 1);
    setSelected(date.toISOString().slice(0, 10));
  }

  return (
    <Overview
      title="Calendar"
      description="Select a day to see open cards due on it."
      action={<BoardPicker boards={boards} value={board?.id ?? ""} onChange={setFilter} />}
    >
      {ready ? (
        <>
          <section className="overflow-hidden rounded-xl border bg-card">
            <div className="flex flex-wrap items-center justify-between gap-2 p-3 sm:p-5">
              <h2 className="text-lg font-semibold tracking-tight" aria-live="polite">
                {dayLabel(day, { month: "long", year: "numeric" })}
              </h2>
              <div className="flex items-center gap-1">
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label="Previous month"
                  onClick={() => moveMonth(-1)}
                >
                  <ChevronLeft />
                </Button>
                <Button size="sm" variant="outline" onClick={() => setSelected("")}>
                  Today
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label="Next month"
                  onClick={() => moveMonth(1)}
                >
                  <ChevronRight />
                </Button>
              </div>
            </div>
            <div className="grid grid-cols-7">
              {days.slice(0, 7).map((key) => (
                <span
                  key={key}
                  className="py-2 text-center text-xs font-medium text-muted-foreground"
                >
                  {dayLabel(key, { weekday: "short" })}
                </span>
              ))}
              {days.map((key) => {
                const due = schedule.get(key) ?? [];
                return (
                  <button
                    key={key}
                    aria-pressed={key === day}
                    aria-current={key === today ? "date" : undefined}
                    className={cn(
                      "flex min-h-14 flex-col items-center gap-1 border-t p-1 text-sm transition-colors focus-visible:z-10 focus-visible:ring-2 focus-visible:ring-inset sm:min-h-20 sm:p-2",
                      day === key
                        ? "bg-brand text-brand-foreground"
                        : key.slice(0, 7) !== day.slice(0, 7)
                          ? "bg-muted text-muted-foreground hover:bg-accent"
                          : "hover:bg-accent"
                    )}
                    onClick={() => setSelected(key)}
                  >
                    <span
                      className={cn(
                        "grid size-6 place-items-center rounded-full",
                        key === today && "border border-current font-bold"
                      )}
                    >
                      {Number(key.slice(-2))}
                    </span>
                    {due.length > 0 && (
                      <span
                        className={cn(
                          "max-w-full truncate rounded-md px-1 text-xs font-semibold",
                          day !== key && "bg-secondary text-secondary-foreground"
                        )}
                      >
                        {due.length}
                        <span className="max-sm:sr-only"> due</span>
                      </span>
                    )}
                    <span className="sr-only">
                      {dayLabel(key, { month: "long", year: "numeric" })}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
          <section className="space-y-3">
            <h2 className="text-lg font-semibold">{dayLabel(day, { dateStyle: "full" })}</h2>
            {schedule.has(day) ? (
              <Agenda rows={schedule.get(day)!} today={today} />
            ) : (
              <p className="text-sm text-muted-foreground">No open cards due this day.</p>
            )}
          </section>
        </>
      ) : (
        <p role="status">Loading calendar…</p>
      )}
    </Overview>
  );
}
