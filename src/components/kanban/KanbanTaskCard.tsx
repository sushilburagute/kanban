"use client";

import * as React from "react";
import { useSortable } from "@dnd-kit/sortable";
import { CalendarClock, GripVertical, ListChecks, Pencil, Repeat2 } from "lucide-react";

import { PRIORITY_DOT, PRIORITY_FILL, PRIORITY_HEIGHT } from "@/lib/priority";
import { toDateInputValue } from "@/lib/kanban";
import { cn } from "@/lib/utils";
import type { KanbanTask, TaskPriority } from "@/types/kanban";

export const TodayContext = React.createContext("");

const dueFormatter = new Intl.DateTimeFormat(undefined, {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});

/**
 * The step wedge. Priority is read from two redundant channels — how tall
 * the fill is and how dense it is — so it survives the palette carrying
 * only one hue.
 */
function PrioritySpine({ priority }: { priority: TaskPriority }) {
  return (
    <span aria-hidden className="absolute inset-y-2.5 left-1.5 w-[3px]">
      <span
        className={cn(
          "block w-full rounded-[1px]",
          PRIORITY_HEIGHT[priority],
          PRIORITY_FILL[priority]
        )}
      />
    </span>
  );
}

type KanbanTaskCardProps = {
  task: KanbanTask;
  /** Whether the task sits in a column that counts as done (mutes overdue state). */
  isDone?: boolean;
  dragDisabled?: boolean;
  /** Position within the column, used to stagger the develop animation. */
  developIndex?: number;
  /** Re-develops this card once after it lands in a new column. */
  justMoved?: boolean;
  onQuickRename: (task: KanbanTask, title: string) => void;
  onSelect?: (task: KanbanTask) => void;
};

export const KanbanTaskCard = React.memo(function KanbanTaskCard({
  task,
  isDone,
  dragDisabled,
  developIndex = 0,
  justMoved,
  onSelect,
  onQuickRename,
}: KanbanTaskCardProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: task.id,
    data: { type: "task", columnId: task.columnId },
    disabled: dragDisabled,
  });

  const style = React.useMemo<React.CSSProperties>(
    () =>
      ({
        transform: transform ? `translate3d(${transform.x}px, ${transform.y}px, 0)` : undefined,
        transition,
        // A card that just landed develops immediately and a little faster;
        // otherwise it waits its turn down the column. Capped at 8 so a long
        // column doesn't leave the last cards visibly lagging.
        animationDelay: justMoved ? "0ms" : `${Math.min(developIndex, 8) * 40}ms`,
        "--develop-duration": justMoved ? "240ms" : undefined,
      }) as React.CSSProperties,
    [transform, transition, developIndex, justMoved]
  );

  const [editing, setEditing] = React.useState<KanbanTask | null>(null);
  const [draft, setDraft] = React.useState("");
  const today = React.useContext(TodayContext);
  const untouchedDays =
    !isDone && today
      ? Math.floor((Date.parse(today) - Date.parse(toDateInputValue(task.updatedAt))) / 86400000)
      : 0;
  const due = React.useMemo(() => {
    const day = toDateInputValue(task.dueDate);
    if (!day) return null;
    return { label: dueFormatter.format(new Date(day)), overdue: !isDone && day < today };
  }, [task.dueDate, isDone, today]);

  return (
    <article
      ref={setNodeRef}
      style={style}
      className={cn(
        "group relative rounded-xl border bg-card py-3 pl-4 pr-3 shadow-xs transition-shadow [overflow-wrap:anywhere]",
        (developIndex < 8 || justMoved) && "develop",
        !dragDisabled && "cursor-grab",
        "hover:border-input hover:shadow-sm",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
        isDragging && "opacity-40"
      )}
    >
      <PrioritySpine priority={task.priority} />

      {editing ? (
        <form
          className="flex items-center gap-1"
          onSubmit={(event) => {
            event.preventDefault();
            const title = draft.trim();
            if (!title) return;
            if (title !== editing.title) onQuickRename(editing, title);
            setEditing(null);
          }}
        >
          <input
            autoFocus
            aria-label="Edit card title"
            value={draft}
            className="min-w-0 flex-1 rounded border p-1 text-sm"
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Escape") setEditing(null);
            }}
          />
          <button type="submit" className="p-1 text-xs font-medium text-brand">
            Save
          </button>
          <button type="button" className="p-1 text-xs" onClick={() => setEditing(null)}>
            Cancel
          </button>
        </form>
      ) : (
        <div className="flex items-start gap-1">
          <h3 className="min-w-0 flex-1">
            <button
              type="button"
              aria-keyshortcuts="E"
              className={cn(
                "w-full text-left text-sm font-semibold leading-snug text-foreground after:absolute after:inset-0 after:rounded-xl focus-visible:after:ring-2 focus-visible:after:ring-ring",
                !dragDisabled && "cursor-grab",
                isDone && "text-muted-foreground line-through decoration-border"
              )}
              onClick={() => onSelect?.(task)}
              onKeyDown={(event) => {
                if (event.key === "e" && !event.ctrlKey && !event.metaKey && !event.altKey) {
                  event.preventDefault();
                  onSelect?.(task);
                }
              }}
              onPointerDown={(event) => {
                if (!dragDisabled && event.pointerType === "mouse")
                  listeners?.onPointerDown?.(event);
              }}
            >
              {task.title}
            </button>
          </h3>
          <button
            type="button"
            className="relative -mt-1 rounded p-1.5 text-muted-foreground hover:bg-accent"
            aria-label={`Rename ${task.title}`}
            onClick={() => {
              setEditing(task);
              setDraft(task.title);
            }}
          >
            <Pencil className="size-3.5" />
          </button>
          <button
            type="button"
            ref={setActivatorNodeRef}
            {...listeners}
            {...attributes}
            disabled={dragDisabled}
            className="relative -mr-1 -mt-1 cursor-grab touch-none rounded p-1.5 text-muted-foreground hover:bg-accent disabled:hidden"
            aria-label={`Drag ${task.title}`}
          >
            <GripVertical className="size-4" />
          </button>
        </div>
      )}

      {task.description ? (
        <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-muted-foreground">
          {task.description}
        </p>
      ) : null}

      <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] text-muted-foreground">
        <span className="inline-flex items-center gap-1.5 capitalize">
          <span aria-hidden className={cn("text-[9px]", PRIORITY_DOT[task.priority])}>
            ●
          </span>
          {task.priority}
        </span>

        {due ? (
          <span
            className={cn(
              "inline-flex items-center gap-1",
              due.overdue && "font-medium text-destructive"
            )}
          >
            <CalendarClock className="h-3 w-3" aria-hidden="true" />
            {due.label}
          </span>
        ) : null}

        {untouchedDays >= 7 && (
          <span
            title="Days since the last edit"
            className="rounded bg-secondary px-1.5 py-0.5 text-secondary-foreground"
          >
            Idle {untouchedDays}d
          </span>
        )}
        {task.recurrence && (
          <span className="inline-flex items-center gap-1">
            <Repeat2 className="size-3" />
            {task.recurrence}
          </span>
        )}
        {!!task.subtasks?.length && (
          <span className="inline-flex items-center gap-1">
            <ListChecks className="size-3" />
            {task.subtasks.filter((step) => step.done).length}/{task.subtasks.length}
          </span>
        )}
        {task.labels.map((label) => (
          <span key={label} className="text-muted-foreground">
            #{label}
          </span>
        ))}
      </div>
    </article>
  );
});

/** Static clone rendered inside the DragOverlay while a card is being dragged. */
export function TaskCardGhost({ task }: { task: KanbanTask }) {
  return (
    <article className="relative w-full rotate-2 rounded-md border border-brand bg-card py-3 pl-4 pr-3 shadow-xl">
      <PrioritySpine priority={task.priority} />
      <h3 className="text-sm font-semibold leading-snug text-foreground">{task.title}</h3>
      {task.description ? (
        <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-muted-foreground">
          {task.description}
        </p>
      ) : null}
    </article>
  );
}
