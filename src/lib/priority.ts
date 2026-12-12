import type { TaskPriority } from "@/types/kanban";

/** Card markers use both height and green intensity to convey priority. */

/** Descending — the order priority is listed in filters and legends. */
export const PRIORITY_ORDER: readonly TaskPriority[] = ["high", "medium", "low"] as const;

/** Ascending — the order the task editor offers, reading low to high. */
export const PRIORITY_ORDER_ASC: readonly TaskPriority[] = ["low", "medium", "high"] as const;

export const PRIORITY_LABEL: Record<TaskPriority, string> = {
  high: "High",
  medium: "Medium",
  low: "Low",
};

/** Abbreviated form, for the filter pills where horizontal room is tight. */
export const PRIORITY_LABEL_SHORT: Record<TaskPriority, string> = {
  high: "High",
  medium: "Med",
  low: "Low",
};

/** Density of the wedge fill. */
export const PRIORITY_FILL: Record<TaskPriority, string> = {
  high: "bg-priority-high",
  medium: "bg-priority-medium",
  low: "bg-priority-low",
};

/** Height of the wedge fill — the second, redundant channel. */
export const PRIORITY_HEIGHT: Record<TaskPriority, string> = {
  high: "h-full",
  medium: "h-2/3",
  low: "h-1/3",
};

/** The `●` glyph in card meta rows and filter pills. */
export const PRIORITY_DOT: Record<TaskPriority, string> = {
  high: "text-priority-high",
  medium: "text-priority-medium",
  low: "text-priority-low",
};
