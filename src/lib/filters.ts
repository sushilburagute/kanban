import { toDateInputValue } from "./kanban";
import type { KanbanTask, TaskPriority } from "../types/kanban";

export type BoardFilter = {
  query: string;
  priorities: TaskPriority[];
  label: string | null;
  due: "all" | "overdue" | "today" | "week" | "none";
};

export const EMPTY_FILTER: BoardFilter = { query: "", priorities: [], label: null, due: "all" };

export function isFilterActive(filter: BoardFilter) {
  return (
    !!filter.query.trim() ||
    !!filter.priorities.length ||
    filter.label !== null ||
    filter.due !== "all"
  );
}

// Stored dates encode a calendar day at UTC midnight. Compare that day with
// the user's local calendar, independent of the current hour or UTC offset.
export function localDateKey(now: Date) {
  return new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()))
    .toISOString()
    .slice(0, 10);
}

export function filterTasks(
  tasks: KanbanTask[],
  filter: BoardFilter,
  doneColumns: ReadonlySet<string>,
  today: string
) {
  if (!isFilterActive(filter)) return tasks;

  const query = filter.query.trim().toLowerCase();
  const end = new Date(today);
  end.setUTCDate(end.getUTCDate() + 7);
  const weekEnd = end.toISOString().slice(0, 10);

  return tasks.filter((task) => {
    if (filter.priorities.length && !filter.priorities.includes(task.priority)) return false;
    if (filter.label && !task.labels.includes(filter.label)) return false;
    if (query) {
      const text = [
        task.title,
        task.description,
        ...task.labels,
        ...(task.subtasks?.map((step) => step.title) ?? []),
      ]
        .join(" ")
        .toLowerCase();
      if (!text.includes(query)) return false;
    }

    if (filter.due === "all") return true;
    const day = toDateInputValue(task.dueDate);
    if (filter.due === "none") return !day;
    if (!day || doneColumns.has(task.columnId)) return false;
    if (filter.due === "overdue") return day < today;
    if (filter.due === "today") return day === today;
    return day > today && day <= weekEnd;
  });
}

export type SavedView = { name: string; filter: BoardFilter };

export function parseSavedViews(raw: string | null): SavedView[] {
  if (!raw) return [];
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(data)) return [];
  return data.filter((view) => {
    const filter = view?.filter;
    return (
      typeof view?.name === "string" &&
      view.name.trim() &&
      typeof filter?.query === "string" &&
      Array.isArray(filter.priorities) &&
      filter.priorities.every(
        (value: unknown) => typeof value === "string" && ["low", "medium", "high"].includes(value)
      ) &&
      (filter.label === null || typeof filter.label === "string") &&
      ["all", "overdue", "today", "week", "none"].includes(filter.due)
    );
  });
}
