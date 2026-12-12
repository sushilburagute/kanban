import type { KanbanBoard, KanbanTask } from "@/types/kanban";
import { localDateKey } from "./filters";
import { toDateInputValue } from "./kanban";

export type CardRow = {
  board: KanbanBoard;
  task: KanbanTask;
  day: string;
  done: boolean;
};

export function cardHref(boardId: string, taskId: string) {
  return `/boards/${encodeURIComponent(boardId)}?card=${encodeURIComponent(taskId)}`;
}

export function cardRows(boards: KanbanBoard[], tasks: Record<string, KanbanTask[]>): CardRow[] {
  return boards.flatMap((board) => {
    const done = new Set(board.columns.filter((c) => c.countsAsDone).map((c) => c.id));
    return (tasks[board.id] ?? [])
      .filter((task) => !task.archivedAt)
      .map((task) => ({
        board,
        task,
        day: toDateInputValue(task.dueDate),
        done: done.has(task.columnId),
      }));
  });
}

// Date-only strings are always UTC midnights, including during DST changes.
export function dayOffset(day: string, offset: number) {
  const date = new Date(day);
  date.setUTCDate(date.getUTCDate() + offset);
  return toDateInputValue(date.toISOString());
}

export function dayLabel(
  day: string,
  options: Intl.DateTimeFormatOptions = { month: "short", day: "numeric" }
) {
  return new Date(day).toLocaleDateString(undefined, { ...options, timeZone: "UTC" });
}

export function monthGrid(selected: string) {
  const start = selected.slice(0, 7) + "-01";
  const first = dayOffset(start, -((new Date(start).getUTCDay() + 6) % 7));
  return Array.from({ length: 42 }, (_, i) => dayOffset(first, i));
}

const byPriority = { high: 0, medium: 1, low: 2 };

export function dailyAgenda(rows: CardRow[], today: string) {
  const groups: Record<
    "Overdue" | "Due today" | "Next seven days" | "Other high priority",
    CardRow[]
  > = {
    Overdue: [],
    "Due today": [],
    "Next seven days": [],
    "Other high priority": [],
  };
  const weekEnd = dayOffset(today, 7);
  for (const row of rows) {
    if (row.done) continue;
    if (row.day && row.day < today) groups.Overdue.push(row);
    else if (row.day === today) groups["Due today"].push(row);
    else if (row.day && row.day <= weekEnd) groups["Next seven days"].push(row);
    else if (row.task.priority === "high") groups["Other high priority"].push(row);
  }
  for (const group of Object.values(groups)) {
    group.sort(
      (a, b) =>
        (a.day || "9999-99-99").localeCompare(b.day || "9999-99-99") ||
        byPriority[a.task.priority] - byPriority[b.task.priority]
    );
  }
  return groups;
}

export function summarizeFlow(
  boards: KanbanBoard[],
  tasks: Record<string, KanbanTask[]>,
  today: string
) {
  const completions = new Map(Array.from({ length: 7 }, (_, i) => [dayOffset(today, i - 6), 0]));
  const visits: { board: string; column: string; averageMs: number; count: number }[] = [];
  for (const board of boards) {
    const durations = new Map<string, { total: number; count: number }>();
    for (const task of tasks[board.id] ?? []) {
      const transitions = task.transitions ?? [];
      for (let i = 1; i < transitions.length; i++) {
        const previous = transitions[i - 1];
        const current = transitions[i];
        const end = Date.parse(current.at);
        const start = Date.parse(previous.at);
        if (!Number.isFinite(end) || !Number.isFinite(start) || end < start) continue;
        if (current.done && !previous.done) {
          const day = localDateKey(new Date(end));
          if (completions.has(day)) completions.set(day, completions.get(day)! + 1);
        }
        // A column's done flag can change while a card stays in place.
        if (current.columnId === previous.columnId) continue;
        let first = i - 1;
        while (first > 0 && transitions[first - 1].columnId === previous.columnId) first--;
        const elapsed = end - Date.parse(transitions[first].at);
        if (!Number.isFinite(elapsed) || elapsed < 0) continue;
        const group = durations.get(previous.columnId) ?? { total: 0, count: 0 };
        group.total += elapsed;
        group.count++;
        durations.set(previous.columnId, group);
      }
    }
    for (const column of board.columns) {
      const group = durations.get(column.id);
      if (group)
        visits.push({
          board: board.name,
          column: column.title,
          averageMs: group.total / group.count,
          count: group.count,
        });
    }
  }
  return { completions: [...completions], visits };
}
