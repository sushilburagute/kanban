"use client";

import * as React from "react";
import { SavedViews } from "./SavedViews";
import { Search, X } from "lucide-react";

import { PRIORITY_DOT, PRIORITY_LABEL_SHORT, PRIORITY_ORDER } from "@/lib/priority";
import { TOGGLE_OFF, TOGGLE_ON } from "@/lib/styles";
import { cn } from "@/lib/utils";
import type { TaskPriority } from "@/types/kanban";
import { EMPTY_FILTER, isFilterActive, type BoardFilter } from "@/lib/filters";

const dueOptions = {
  all: "All dates",
  overdue: "Overdue",
  today: "Due today",
  week: "Next 7 days",
  none: "No due date",
};

type FilterBarProps = {
  boardId: string;
  filter: BoardFilter;
  onChange: (filter: BoardFilter) => void;
  labels: string[];
};

export function FilterBar({ boardId, filter, onChange, labels }: FilterBarProps) {
  const active = isFilterActive(filter);
  const searchRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (
        document.querySelector('[role="dialog"]') ||
        event.key !== "/" ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey
      )
        return;
      const target = event.target as HTMLElement | null;
      if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
      event.preventDefault();
      searchRef.current?.focus();
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  const togglePriority = (priority: TaskPriority) => {
    const priorities = filter.priorities.includes(priority)
      ? filter.priorities.filter((item) => item !== priority)
      : [...filter.priorities, priority];
    onChange({ ...filter, priorities });
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="relative max-sm:w-full">
        <Search
          className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <input
          ref={searchRef}
          type="search"
          value={filter.query}
          onChange={(event) => onChange({ ...filter, query: event.target.value })}
          placeholder="Search cards…  ( / )"
          className="h-9 w-56 max-sm:w-full rounded-md border border-input bg-transparent pl-8 pr-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          aria-label="Search cards"
        />
      </div>

      <div className="flex items-center gap-1" role="group" aria-label="Filter by priority">
        {PRIORITY_ORDER.map((priority) => {
          const selected = filter.priorities.includes(priority);
          return (
            <button
              key={priority}
              type="button"
              aria-pressed={selected}
              onClick={() => togglePriority(priority)}
              className={cn(
                "inline-flex h-9 items-center gap-1.5 rounded-md border px-2.5 font-mono text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                selected ? TOGGLE_ON : cn("border-input", TOGGLE_OFF)
              )}
            >
              <span aria-hidden className={cn("text-[8px]", PRIORITY_DOT[priority])}>
                ●
              </span>
              {PRIORITY_LABEL_SHORT[priority]}
            </button>
          );
        })}
      </div>

      <select
        value={filter.due}
        onChange={(event) => onChange({ ...filter, due: event.target.value as BoardFilter["due"] })}
        className={cn(
          "h-9 max-w-full rounded-md border border-input bg-transparent px-2 font-mono text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          filter.due === "all" ? "text-muted-foreground" : "text-foreground"
        )}
        aria-label="Filter by due date"
      >
        {Object.entries(dueOptions).map(([value, label]) => (
          <option key={value} value={value} className="bg-card text-foreground">
            {label}
          </option>
        ))}
      </select>

      {labels.length || filter.label ? (
        <select
          value={filter.label ?? ""}
          onChange={(event) => onChange({ ...filter, label: event.target.value || null })}
          className={cn(
            "h-9 max-w-full rounded-md border border-input bg-transparent px-2 font-mono text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            filter.label ? "text-foreground" : "text-muted-foreground"
          )}
          aria-label="Filter by label"
        >
          <option value="" className="bg-card text-foreground">
            All labels
          </option>
          {filter.label && !labels.includes(filter.label) && (
            <option value={filter.label}>#{filter.label}</option>
          )}
          {labels.map((label) => (
            <option key={label} value={label} className="bg-card text-foreground">
              #{label}
            </option>
          ))}
        </select>
      ) : null}

      <SavedViews boardId={boardId} filter={filter} onChange={onChange} />
      {active ? (
        <button
          type="button"
          onClick={() => onChange(EMPTY_FILTER)}
          className="inline-flex h-8 items-center gap-1 rounded-md px-2 text-xs font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
          Clear
        </button>
      ) : null}
    </div>
  );
}
