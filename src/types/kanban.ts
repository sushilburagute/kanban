export type TaskPriority = "low" | "medium" | "high";

export type Recurrence = "daily" | "weekly" | "monthly";
export type Subtask = { id: string; title: string; done: boolean };
export type TaskTransition = { columnId: string; at: string; done: boolean };
export type BoardTemplate = "blank" | "personal" | "software" | "content";

export interface BoardColumn {
  id: string;
  title: string;
  /** Tasks in this column count toward completion in stats. */
  countsAsDone: boolean;
  wipLimit?: number;
}

export interface KanbanBoard {
  id: string;
  name: string;
  columns: BoardColumn[];
  icon?: string;
  accent?: string;
  createdAt: string; // ISO-8601
  updatedAt: string; // ISO-8601
}

export interface KanbanTask {
  id: string;
  columnId: string;
  title: string;
  description?: string;
  labels: string[];
  order: number;
  priority: TaskPriority;
  subtasks?: Subtask[];
  recurrence?: Recurrence;
  archivedAt?: string;
  transitions?: TaskTransition[];
  dueDate?: string; // ISO-8601
  createdAt: string; // ISO-8601
  updatedAt: string; // ISO-8601
}

export interface WorkspaceExport {
  app: "kanban";
  version: 1;
  exportedAt: string;
  boards: Array<KanbanBoard & { tasks: KanbanTask[] }>;
}

export type BoardSnapshot = {
  id: string;
  name: string;
  total: number;
  done: number;
  perColumn: Array<{ column: BoardColumn; count: number }>;
  lastUpdatedAt?: string;
  upcomingDueDate?: string;
};
