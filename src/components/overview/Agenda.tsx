import Link from "next/link";
import { ArrowUpRight, Flag } from "lucide-react";
import { cardHref, dayLabel, type CardRow } from "@/lib/workspace-overview";
import { cn } from "@/lib/utils";
import type { KanbanBoard } from "@/types/kanban";

export function Overview({
  title,
  description,
  action,
  children,
}: {
  title: string;
  description: React.ReactNode;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <main className="mx-auto w-full max-w-6xl space-y-7 px-4 py-8 sm:px-6 lg:px-10 lg:py-10">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">{title}</h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">
            {description}
          </p>
        </div>
        {action}
      </header>
      {children}
    </main>
  );
}

export function BoardPicker({
  boards,
  value,
  onChange,
}: {
  boards: KanbanBoard[];
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <select
      aria-label="Filter by board"
      className="h-10 max-w-full rounded-lg border border-input bg-card px-3 text-sm focus-visible:ring-2 sm:max-w-56"
      value={value}
      onChange={(event) => onChange(event.target.value)}
    >
      <option value="">All boards</option>
      {boards.map((board) => (
        <option key={board.id} value={board.id}>
          {board.name}
        </option>
      ))}
    </select>
  );
}

export function Agenda({ rows, today }: { rows: CardRow[]; today: string }) {
  return (
    <ul className="divide-y overflow-hidden rounded-xl border bg-card">
      {rows.map(({ board, task, day }) => (
        <li key={cardHref(board.id, task.id)}>
          <Link
            prefetch={false}
            href={cardHref(board.id, task.id)}
            className="group flex items-center gap-3 px-4 py-3 hover:bg-muted focus-visible:ring-2 focus-visible:ring-inset"
          >
            <span
              className="size-2.5 shrink-0 rounded-full bg-brand"
              style={{ backgroundColor: board.accent }}
            />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium">{task.title}</span>
              <span className="block truncate text-xs text-muted-foreground">{board.name}</span>
            </span>
            {task.priority === "high" && (
              <span className="flex items-center gap-1 text-xs text-brand">
                <Flag size={14} aria-hidden />
                <span className="max-sm:sr-only">High priority</span>
              </span>
            )}
            {day && (
              <time
                dateTime={day}
                className={cn(
                  "shrink-0 text-sm text-muted-foreground",
                  day < today && "text-destructive"
                )}
              >
                {day === today
                  ? "Today"
                  : dayLabel(day, {
                      month: "short",
                      day: "numeric",
                      year: day.slice(0, 4) === today.slice(0, 4) ? undefined : "numeric",
                    })}
              </time>
            )}
            <ArrowUpRight
              size={16}
              className="hidden text-muted-foreground group-hover:text-brand sm:block"
            />
          </Link>
        </li>
      ))}
    </ul>
  );
}
