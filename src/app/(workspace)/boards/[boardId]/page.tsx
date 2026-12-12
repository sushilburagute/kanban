"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import { useRouter, useSearchParams } from "next/navigation";
import { Pencil, Plus } from "lucide-react";

import { KanbanBoard } from "@/components/kanban/KanbanBoard";
import { BoardHeaderSkeleton, KanbanBoardSkeleton } from "@/components/kanban/KanbanSkeleton";
import { BoardTools } from "@/components/kanban/BoardTools";
import type { TaskDialogFormValues } from "@/components/kanban/TaskDialog";
import { ColumnDialog } from "@/components/kanban/ColumnDialog";
import {
  EMPTY_FILTER,
  isFilterActive,
  filterTasks,
  localDateKey,
  type BoardFilter,
} from "@/lib/filters";
import { FilterBar } from "@/components/kanban/FilterBar";
import { TodayContext } from "@/components/kanban/KanbanTaskCard";
import { CreateBoardDialog } from "@/components/boards/BoardDialogs";
import { Button } from "@/components/ui/button";
import { useBoardTasks, useWorkspaceHydration } from "@/hooks/use-workspace";
import { useWorkspaceStore } from "@/store/workspace";
import {
  formatLabelsForInput,
  fromDateInputValue,
  parseLabels,
  toDateInputValue,
} from "@/lib/kanban";
import { cn } from "@/lib/utils";
import type { BoardColumn, KanbanBoard as Board, KanbanTask } from "@/types/kanban";

const TaskDialog = dynamic(() =>
  import("@/components/kanban/TaskDialog").then((module) => module.TaskDialog)
);
const editCard = (task: KanbanTask): TaskEditorState => ({
  mode: "edit",
  taskId: task.id,
  updatedAt: task.updatedAt,
});

type TaskEditorState =
  | { mode: "closed" }
  | { mode: "create"; columnId: string }
  | { mode: "edit"; taskId: string; updatedAt: string };

type BoardPageParams = { boardId?: string };

export default function BoardPage({ params }: { params?: Promise<BoardPageParams> }) {
  const router = useRouter();
  const hydrated = useWorkspaceHydration();
  const boards = useWorkspaceStore((state) => state.boards);

  const paramsPromise = React.useMemo(
    () => params ?? Promise.resolve<BoardPageParams>({}),
    [params]
  );
  const resolvedParams = React.use(paramsPromise);
  // Offline navigation may serve the cached /boards shell without route params.
  const requestedBoardId =
    resolvedParams?.boardId ??
    (hydrated && typeof window !== "undefined"
      ? window.location.pathname.split("/")[2]
      : undefined);

  const activeBoard = boards.find((board) => board.id === requestedBoardId);

  React.useEffect(() => {
    if (!hydrated || activeBoard) return;
    if (boards.length > 0) {
      router.replace(`/boards/${boards[0].id}`);
    }
  }, [hydrated, activeBoard, boards, router]);

  if (!hydrated) {
    return (
      <BoardShell>
        <BoardHeaderSkeleton />
        <KanbanBoardSkeleton />
      </BoardShell>
    );
  }

  if (!activeBoard) {
    if (boards.length === 0) {
      return <EmptyWorkspace />;
    }
    return (
      <BoardShell>
        <BoardHeaderSkeleton />
        <KanbanBoardSkeleton />
      </BoardShell>
    );
  }

  return <BoardView key={activeBoard.id} board={activeBoard} />;
}

function BoardShell({ children }: { children: React.ReactNode }) {
  return (
    // min-w-0 is load-bearing: as a flex item beside the sidebar this defaults
    // to min-width:auto, so the board's columns set a min-content floor that
    // stops it shrinking and pushes the whole document into horizontal scroll.
    // Letting it shrink hands scrolling back to the overflow-x-auto rail below.
    <main className="flex min-h-[calc(100dvh-3.5rem)] min-w-0 flex-1 flex-col bg-background">
      <div className="flex min-w-0 flex-1 flex-col gap-4 px-4 pb-4 pt-5 sm:px-6 lg:px-8">
        {children}
      </div>
    </main>
  );
}

function EmptyWorkspace() {
  const [createOpen, setCreateOpen] = React.useState(false);

  return (
    <main className="flex min-h-[calc(100dvh-3.5rem)] w-full items-center justify-center bg-background px-4">
      <div className="flex max-w-md flex-col items-center gap-5 text-center">
        <div
          aria-hidden
          className="h-40 w-52 -rotate-3 rounded-xl border-8 border-card bg-[url(/pass.svg)] bg-cover bg-center shadow-lg"
        />
        <div className="space-y-2">
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Plan your first project
          </h1>
          <p className="text-sm text-muted-foreground">
            Start with a template or create a blank board. You can add guide cards for a quick tour.
          </p>
        </div>
        <Button size="lg" variant="brand" onClick={() => setCreateOpen(true)}>
          <Plus className="mr-1 h-4 w-4" />
          Create board
        </Button>
      </div>

      <CreateBoardDialog open={createOpen} onOpenChange={setCreateOpen} />
    </main>
  );
}

// Refresh all cards together at local midnight, including after laptop sleep.
function useToday() {
  const [today, setToday] = React.useState(() => localDateKey(new Date()));

  React.useEffect(() => {
    let timer: number;
    function schedule() {
      window.clearTimeout(timer);
      const now = new Date();
      setToday(localDateKey(now));
      const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
      timer = window.setTimeout(schedule, midnight.getTime() - now.getTime());
    }
    schedule();
    window.addEventListener("focus", schedule);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("focus", schedule);
    };
  }, []);

  return today;
}

function BoardView({ board }: { board: Board }) {
  const { tasks: allTasks, ready } = useBoardTasks(board.id);
  const tasks = React.useMemo(() => allTasks.filter((task) => !task.archivedAt), [allTasks]);
  const archived = React.useMemo(() => allTasks.filter((task) => !!task.archivedAt), [allTasks]);
  const setBoardTasks = useWorkspaceStore((state) => state.setBoardTasks);
  const reorderColumns = useWorkspaceStore((state) => state.reorderColumns);
  const addColumn = useWorkspaceStore((state) => state.addColumn);
  const createTask = useWorkspaceStore((state) => state.createTask);
  const updateTask = useWorkspaceStore((state) => state.updateTask);
  const deleteTask = useWorkspaceStore((state) => state.deleteTask);

  const [taskEditor, setTaskEditor] = React.useState<TaskEditorState>({ mode: "closed" });
  const [editingColumn, setEditingColumn] = React.useState<BoardColumn | null>(null);
  const [filter, setFilter] = React.useState<BoardFilter>(EMPTY_FILTER);

  const openTask = React.useCallback((task: KanbanTask) => setTaskEditor(editCard(task)), []);
  const quickCreate = React.useCallback(
    (columnId: string, title: string) => {
      createTask(board.id, { columnId, title, labels: [], priority: "medium" });
    },
    [board.id, createTask]
  );
  const quickRename = React.useCallback(
    (task: KanbanTask, title: string) => {
      updateTask(board.id, task.id, { ...task, title }, task.updatedAt);
    },
    [board.id, updateTask]
  );

  React.useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if (
        !ready ||
        event.defaultPrevented ||
        event.repeat ||
        event.altKey ||
        event.isComposing ||
        document.querySelector('[role="dialog"]') ||
        (event.target instanceof HTMLElement &&
          (event.target.isContentEditable || event.target.closest("input,textarea,select")))
      )
        return;
      if (event.metaKey || event.ctrlKey) {
        const key = event.key.toLowerCase();
        if (key !== "z" && key !== "y") return;
        event.preventDefault();
        const store = useWorkspaceStore.getState();
        if (event.shiftKey || key === "y") store.redo(board.id);
        else store.undo(board.id);
      } else if (event.key === "n" && board.columns.length) {
        event.preventDefault();
        setTaskEditor({ mode: "create", columnId: board.columns[0].id });
      }
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, [board.id, board.columns, ready]);

  const today = useToday();
  const doneColumns = React.useMemo(
    () => new Set(board.columns.filter((column) => column.countsAsDone).map((column) => column.id)),
    [board.columns]
  );
  const filtering = isFilterActive(filter);
  const visibleTasks = React.useMemo(
    () => filterTasks(tasks, filter, doneColumns, today),
    [tasks, filter, doneColumns, today]
  );

  const totalsByColumn = React.useMemo(() => {
    const totals: Record<string, number> = Object.create(null);
    for (const task of tasks) {
      totals[task.columnId] = (totals[task.columnId] ?? 0) + 1;
    }
    return totals;
  }, [tasks]);

  const allLabels = React.useMemo(() => {
    const set = new Set<string>();
    tasks.forEach((task) => task.labels.forEach((label) => set.add(label)));
    return [...set].sort((a, b) => a.localeCompare(b));
  }, [tasks]);

  const doneCount = React.useMemo(
    () => tasks.filter((task) => doneColumns.has(task.columnId)).length,
    [doneColumns, tasks]
  );

  const dialogInitialValues = React.useMemo<TaskDialogFormValues>(() => {
    if (taskEditor.mode === "create") {
      return {
        title: "",
        description: "",
        columnId: taskEditor.columnId,
        priority: "medium",
        dueDate: "",
        labels: "",
        subtasks: [],
      };
    }

    if (taskEditor.mode === "edit") {
      const task = tasks.find((item) => item.id === taskEditor.taskId);
      if (task) {
        return {
          title: task.title,
          description: task.description ?? "",
          columnId: task.columnId,
          priority: task.priority,
          dueDate: toDateInputValue(task.dueDate),
          labels: formatLabelsForInput(task.labels),
          subtasks: task.subtasks ?? [],
          recurrence: task.recurrence,
        };
      }
    }

    return {
      title: "",
      description: "",
      columnId: board.columns[0]?.id ?? "",
      priority: "medium",
      dueDate: "",
      labels: "",
      subtasks: [],
    };
  }, [taskEditor, tasks, board.columns]);

  const handleTaskDialogSubmit = React.useCallback(
    (values: TaskDialogFormValues) => {
      const input = {
        title: values.title.trim(),
        description: values.description.trim() || undefined,
        columnId: values.columnId,
        priority: values.priority,
        dueDate: fromDateInputValue(values.dueDate),
        labels: [...new Set(parseLabels(values.labels))],
        subtasks: values.subtasks,
        recurrence: values.recurrence,
      };

      if (taskEditor.mode === "create") {
        createTask(board.id, input);
      } else if (taskEditor.mode === "edit") {
        updateTask(board.id, taskEditor.taskId, input, taskEditor.updatedAt);
      }

      setTaskEditor({ mode: "closed" });
    },
    [board.id, taskEditor, createTask, updateTask]
  );

  const handleTaskDelete = React.useCallback(() => {
    if (taskEditor.mode !== "edit") return;
    deleteTask(board.id, taskEditor.taskId, taskEditor.updatedAt);
    setTaskEditor({ mode: "closed" });
  }, [board.id, taskEditor, deleteTask]);

  return (
    <BoardShell>
      {ready && (
        <React.Suspense fallback={null}>
          <RequestedCard board={board} tasks={tasks} onOpen={setTaskEditor} />
        </React.Suspense>
      )}
      <header className="relative isolate flex flex-wrap items-center justify-between gap-3 max-sm:sticky max-sm:top-14 max-sm:z-20 max-sm:bg-background max-sm:py-1">
        {board.accent && (
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 -z-10 rounded-xl bg-[url(/route.svg)] bg-cover bg-center opacity-[.07]"
          />
        )}
        <div className="flex min-w-0 max-w-full items-center gap-3">
          <span
            aria-hidden
            className="grid size-11 shrink-0 place-items-center overflow-hidden rounded-xl bg-secondary text-xl"
            style={
              board.accent
                ? { backgroundColor: `color-mix(in srgb, ${board.accent} 22%, var(--card))` }
                : undefined
            }
          >
            {board.icon || (
              <span
                className="size-4 rounded-full bg-brand"
                style={{ backgroundColor: board.accent }}
              />
            )}
          </span>
          <div className="min-w-0">
            <BoardTitle board={board} />
            <div className="flex items-center gap-3 text-xs text-muted-foreground">
              {tasks.length} {tasks.length === 1 ? "card" : "cards"} · {doneCount} done
              <span aria-hidden className="h-1.5 w-20 overflow-hidden rounded-full bg-secondary">
                <span
                  className="block h-full rounded-full bg-brand transition-[width] motion-reduce:transition-none"
                  style={{
                    width: tasks.length ? `${(doneCount / tasks.length) * 100}%` : "0%",
                    backgroundColor: board.accent,
                  }}
                />
              </span>
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 max-sm:w-full max-sm:justify-between">
          {ready && <BoardTools board={board} archived={archived} />}
          <Button
            variant="brand"
            onClick={() => setTaskEditor({ mode: "create", columnId: board.columns[0]?.id ?? "" })}
            disabled={!ready || !board.columns.length}
          >
            <Plus />
            Add card
          </Button>
        </div>
      </header>

      <div className="space-y-2">
        <FilterBar boardId={board.id} filter={filter} onChange={setFilter} labels={allLabels} />

        {filtering ? (
          <p role="status" className="font-mono text-xs text-muted-foreground">
            Showing {visibleTasks.length} of {tasks.length} cards — drag is off while filtering.
          </p>
        ) : null}
      </div>

      <div className="-mx-4 flex-1 snap-x snap-proximity scroll-px-4 overflow-x-auto px-4 sm:snap-none sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
        {ready ? (
          <TodayContext value={today}>
            <KanbanBoard
              columns={board.columns}
              tasks={visibleTasks}
              totalsByColumn={totalsByColumn}
              filtering={filtering}
              onTasksChange={(next) => setBoardTasks(board.id, next)}
              onColumnsReorder={(from, to) => reorderColumns(board.id, from, to)}
              onAddColumn={(title) => addColumn(board.id, title)}
              onAddTask={(columnId) => setTaskEditor({ mode: "create", columnId })}
              onTaskOpen={openTask}
              onQuickCreate={quickCreate}
              onQuickRename={quickRename}
              onEditColumn={setEditingColumn}
            />
          </TodayContext>
        ) : (
          <KanbanBoardSkeleton columns={board.columns.length} />
        )}
      </div>

      {taskEditor.mode !== "closed" && (
        <TaskDialog
          key={taskEditor.mode === "edit" ? taskEditor.taskId : "new"}
          mode={taskEditor.mode}
          columns={board.columns}
          initialValues={dialogInitialValues}
          onClose={() => setTaskEditor({ mode: "closed" })}
          onSubmit={handleTaskDialogSubmit}
          onDelete={handleTaskDelete}
          onArchive={() => {
            if (taskEditor.mode === "edit") {
              useWorkspaceStore.getState().archiveTask(board.id, taskEditor.taskId);
              setTaskEditor({ mode: "closed" });
            }
          }}
        />
      )}

      <ColumnDialog
        boardId={board.id}
        column={editingColumn}
        columnCount={board.columns.length}
        onClose={() => setEditingColumn(null)}
      />
    </BoardShell>
  );
}

function BoardTitle({ board }: { board: Board }) {
  const renameBoard = useWorkspaceStore((state) => state.renameBoard);
  const [editing, setEditing] = React.useState(false);
  const [draft, setDraft] = React.useState(board.name);

  const commit = () => {
    setEditing(false);
    const trimmed = draft.trim();
    if (trimmed && trimmed !== board.name) {
      renameBoard(board.id, trimmed);
    } else {
      setDraft(board.name);
    }
  };

  if (editing) {
    return (
      <input
        autoFocus
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === "Enter") commit();
          if (event.key === "Escape") {
            setDraft(board.name);
            setEditing(false);
          }
        }}
        className="w-full max-w-xl border-b-2 border-brand bg-transparent text-2xl font-bold tracking-tight text-foreground outline-none"
        aria-label="Board name"
      />
    );
  }

  return (
    <button
      type="button"
      onClick={() => {
        setDraft(board.name);
        setEditing(true);
      }}
      className={cn(
        "group flex max-w-full min-w-0 items-center gap-2 rounded-sm text-left",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
      )}
      title="Rename board"
    >
      <h1 className="truncate border-b-2 border-transparent text-2xl font-bold tracking-tight text-foreground group-hover:border-brand">
        {board.name}
      </h1>
      <Pencil
        className="h-4 w-4 shrink-0 text-muted-foreground/0 transition-colors group-hover:text-muted-foreground"
        aria-hidden="true"
      />
    </button>
  );
}

function RequestedCard({
  board,
  tasks,
  onOpen,
}: {
  board: Board;
  tasks: KanbanTask[];
  onOpen: (editor: TaskEditorState) => void;
}) {
  const params = useSearchParams();
  const router = useRouter();
  React.useEffect(() => {
    const id = params.get("card");
    if (!id && params.get("new") !== "1") return;
    const task = tasks.find((item) => item.id === id);
    if (task) onOpen(editCard(task));
    else if (!id) onOpen({ mode: "create", columnId: board.columns[0].id });
    router.replace(`/boards/${board.id}`, { scroll: false });
  }, [params, tasks, board, onOpen, router]);
  return null;
}
