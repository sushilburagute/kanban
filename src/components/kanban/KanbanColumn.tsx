"use client";

import * as React from "react";
import { useDroppable } from "@dnd-kit/core";
import { SortableContext, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { Check, GripVertical, Pencil, Plus } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type { BoardColumn, KanbanTask } from "@/types/kanban";

import { KanbanTaskCard } from "./KanbanTaskCard";

type KanbanColumnProps = {
  column: BoardColumn;
  tasks: KanbanTask[];
  totalCount: number;
  filtering: boolean;
  dragDisabled: boolean;
  /** Task that most recently landed here from a drag, re-developed once. */
  lastMovedTaskId?: string | null;
  onAddTask: (columnId: string) => void;
  onTaskOpen: (task: KanbanTask) => void;
  onQuickCreate: (columnId: string, title: string) => void;
  onQuickRename: (task: KanbanTask, title: string) => void;
  onEditColumn: (column: BoardColumn) => void;
};

export function KanbanColumn({
  column,
  tasks,
  totalCount,
  filtering,
  dragDisabled,
  lastMovedTaskId,
  onAddTask,
  onTaskOpen,
  onQuickCreate,
  onQuickRename,
  onEditColumn,
}: KanbanColumnProps) {
  // Bound sortable registrations and DOM work for large imports. Search always
  // includes every card and drag ordering is calculated against the full list.
  const [limit, setLimit] = React.useState(40);
  const [adding, setAdding] = React.useState(false);
  const [draft, setDraft] = React.useState("");
  const shown = React.useMemo(() => tasks.slice(0, limit), [tasks, limit]);
  const exceeded = !!column.wipLimit && totalCount > column.wipLimit;
  const {
    attributes,
    listeners,
    setNodeRef: setSortableRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: `column:${column.id}`,
    data: { type: "column", columnId: column.id },
    disabled: dragDisabled,
  });

  const { setNodeRef: setDroppableRef, isOver } = useDroppable({
    id: `drop:${column.id}`,
    data: { type: "column-drop", columnId: column.id },
  });

  const style = React.useMemo<React.CSSProperties>(
    () => ({
      transform: transform ? `translate3d(${transform.x}px, ${transform.y}px, 0)` : undefined,
      transition,
    }),
    [transform, transition]
  );

  return (
    <section
      ref={setSortableRef}
      style={style}
      className={cn(
        "flex w-[min(84vw,320px)] shrink-0 snap-start flex-col rounded-2xl bg-muted/75 p-2.5",
        isDragging && "opacity-50"
      )}
      aria-label={`${column.title} column`}
    >
      <header
        className={cn(
          "group/column flex items-center gap-1.5 border-b pb-2 pl-1 transition-colors",
          isOver && "border-b-brand"
        )}
      >
        <button
          type="button"
          ref={setActivatorNodeRef}
          {...listeners}
          {...attributes}
          disabled={dragDisabled}
          className="-ml-1 cursor-grab touch-none rounded p-1 text-muted-foreground hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring disabled:hidden"
          aria-label={`Reorder ${column.title} column`}
        >
          <GripVertical className="h-4 w-4" aria-hidden="true" />
        </button>

        <h2 className="min-w-0 truncate text-sm font-semibold text-foreground">{column.title}</h2>

        {column.countsAsDone ? (
          <Check
            className="h-3.5 w-3.5 shrink-0 text-muted-foreground"
            aria-label="Cards here count as done"
          />
        ) : null}

        <div className="ml-auto flex items-center gap-1.5">
          <span className="rounded-full bg-card px-2 py-1 font-mono text-[11px] leading-none text-muted-foreground">
            {filtering ? `${tasks.length}/${totalCount}` : totalCount}
            {column.wipLimit ? ` of ${column.wipLimit}` : ""}
          </span>
          <button
            type="button"
            onClick={() => onEditColumn(column)}
            className="rounded p-2 text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
            aria-label={`Edit ${column.title} column`}
          >
            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </header>

      {exceeded && (
        <p role="status" className="px-2 pt-2 text-xs font-medium text-destructive">
          {totalCount - column.wipLimit!} over the limit
        </p>
      )}

      <SortableContext
        id={column.id}
        items={shown.map((task) => task.id)}
        strategy={verticalListSortingStrategy}
      >
        <div
          ref={setDroppableRef}
          className={cn(
            "flex min-h-[120px] flex-1 flex-col gap-2 rounded-lg py-2.5 transition-colors",
            isOver && "bg-secondary/60"
          )}
        >
          {tasks.length ? (
            shown.map((task, index) => (
              <KanbanTaskCard
                key={task.id}
                task={task}
                isDone={column.countsAsDone}
                dragDisabled={dragDisabled}
                developIndex={index}
                justMoved={task.id === lastMovedTaskId}
                onSelect={onTaskOpen}
                onQuickRename={onQuickRename}
              />
            ))
          ) : (
            <div className="flex flex-1 items-center justify-center rounded-md border border-dashed p-4 text-center font-mono text-xs text-muted-foreground">
              {filtering && totalCount > 0 ? "No matching cards" : "No cards yet"}
            </div>
          )}
        </div>
      </SortableContext>

      {tasks.length > limit && (
        <Button variant="ghost" size="sm" onClick={() => setLimit(limit + 40)}>
          Show more ({tasks.length - limit} remaining)
        </Button>
      )}
      {adding ? (
        <form
          className="space-y-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (!draft.trim()) return;
            onQuickCreate(column.id, draft.trim());
            setDraft("");
            setAdding(false);
          }}
        >
          <Input
            autoFocus
            value={draft}
            placeholder="Card title"
            aria-label="Quick card title"
            className="bg-card"
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                setAdding(false);
                setDraft("");
              }
            }}
          />
          <div className="flex gap-2">
            <Button size="sm" variant="brand" type="submit" disabled={!draft.trim()}>
              Add
            </Button>
            <Button
              size="sm"
              variant="ghost"
              type="button"
              onClick={() => {
                setAdding(false);
                setDraft("");
              }}
            >
              Cancel
            </Button>
          </div>
        </form>
      ) : (
        <div className="flex gap-2">
          <Button
            className="flex-1 justify-start text-muted-foreground"
            variant="ghost"
            size="sm"
            onClick={() => setAdding(true)}
          >
            <Plus />
            Quick add
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onAddTask(column.id)}
            aria-label={`Details for a new card in ${column.title}`}
          >
            Details
          </Button>
        </div>
      )}
    </section>
  );
}
