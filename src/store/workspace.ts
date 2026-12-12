import { create } from "zustand";
import { toast } from "sonner";

import { trackEvent } from "@/lib/analytics";
import {
  generateBoardId,
  generateColumnId,
  generateTaskId,
  instantiateTemplate,
  nextDueDate,
  normalizeTaskOrder,
} from "@/lib/kanban";
import {
  commitBoard,
  importWorkspace,
  readWorkspace,
  readRevision,
  RevisionConflict,
  type BoardData,
  type ParsedImport,
} from "@/lib/storage";
import type { BoardColumn, BoardTemplate, KanbanBoard, KanbanTask } from "@/types/kanban";

export type TaskInput = Omit<KanbanTask, "id" | "order" | "createdAt" | "updatedAt">;
type HistoryEntry = BoardData & { at: string; label: string };
type Journal = Record<string, HistoryEntry[]>;
type Appearance = Pick<KanbanBoard, "accent" | "icon">;
type Change = (before: BoardData) => BoardData;

type WorkspaceState = ParsedImport & {
  hydrated: boolean;
  readFailed: boolean;
  revision: number;
  saveStatus: "saved" | "saving" | "error";
  history: Journal;
  future: Journal;

  hydrate: () => Promise<void>;
  loadBoardTasks: (boardId: string) => Promise<void>;
  loadAllTasks: () => Promise<void>;
  flush: () => Promise<void>;
  retrySave: () => Promise<void>;

  addBoard: (
    name: string,
    options?: { withSeedData?: boolean; template?: BoardTemplate }
  ) => Promise<KanbanBoard>;
  renameBoard: (boardId: string, name: string) => void;
  deleteBoard: (boardId: string) => Promise<void>;
  duplicateBoard: (boardId: string) => Promise<KanbanBoard>;
  updateAppearance: (boardId: string, patch: Appearance) => void;
  undo: (boardId: string) => void;
  redo: (boardId: string) => void;
  restoreHistory: (boardId: string, index: number) => void;

  addColumn: (boardId: string, title: string) => void;
  updateColumn: (
    boardId: string,
    columnId: string,
    patch: Partial<Omit<BoardColumn, "id">>
  ) => void;
  deleteColumn: (boardId: string, columnId: string, mode: "move" | "delete") => void;
  reorderColumns: (boardId: string, fromIndex: number, toIndex: number) => void;

  createTask: (boardId: string, input: TaskInput) => void;
  updateTask: (
    boardId: string,
    taskId: string,
    input: TaskInput,
    expectedUpdatedAt?: string
  ) => void;
  deleteTask: (boardId: string, taskId: string, expectedUpdatedAt?: string) => void;
  archiveTask: (boardId: string, taskId: string, archived?: boolean) => void;
  setBoardTasks: (boardId: string, tasks: KanbanTask[]) => void;

  resetWorkspace: () => Promise<void>;
  applyImport: (data: ParsedImport, expectedRevision?: number) => Promise<void>;
};

const timestamp = () => new Date().toISOString();
const HISTORY_LIMIT = 30;

function transition(board: KanbanBoard, columnId: string, at: string) {
  const column = board.columns.find((item) => item.id === columnId);
  if (!column) throw new RevisionConflict();
  return { columnId, at, done: column.countsAsDone };
}

/** Record changes consistently for drag, dialog edits and lane changes. */
function withTransitions(before: BoardData, after: BoardData): BoardData {
  if (before.tasks === after.tasks && before.board.columns === after.board.columns) return after;
  const previous = new Map(before.tasks.map((task) => [task.id, task]));
  const open = after.board.columns.find((column) => !column.countsAsDone);
  const changed = new Set<string>();
  const repeated: KanbanTask[] = [];
  const at = timestamp();
  const tasks = after.tasks.map((task) => {
    const old = previous.get(task.id);
    previous.delete(task.id);
    if (
      old?.columnId !== task.columnId ||
      old.order !== task.order ||
      old.archivedAt !== task.archivedAt
    ) {
      changed.add(task.columnId);
      if (old) changed.add(old.columnId);
    }
    if (old === task && before.board.columns === after.board.columns) return task;
    const to = transition(after.board, task.columnId, at);
    if (!old) return { ...task, transitions: [to] };
    const from = transition(before.board, old.columnId, old.createdAt);
    if (from.columnId === to.columnId && from.done === to.done) return task;

    const moved = { ...task, updatedAt: at, transitions: [...(old.transitions ?? [from]), to] };
    if (!from.done && to.done && task.recurrence && !task.archivedAt && open) {
      changed.add(open.id);
      repeated.push({
        ...task,
        id: generateTaskId(),
        columnId: open.id,
        order: after.tasks.length + repeated.length,
        dueDate: nextDueDate(task.recurrence, task.dueDate, new Date(at)),
        createdAt: at,
        updatedAt: at,
        subtasks: task.subtasks?.map((item) => ({ ...item, done: false })),
        transitions: [transition(after.board, open.id, at)],
      });
      // Only the successor remains recurring. Reopening the completed
      // occurrence and completing it again must not create a duplicate.
      moved.recurrence = undefined;
    }
    return moved;
  });
  for (const removed of previous.values()) changed.add(removed.columnId);
  return {
    ...after,
    tasks: changed.size ? normalizeTaskOrder(tasks.concat(repeated), changed) : tasks,
  };
}

function append(entries: HistoryEntry[] = [], data: BoardData, label: string) {
  return [...entries.slice(1 - HISTORY_LIMIT), { ...data, at: timestamp(), label }];
}

export const useWorkspaceStore = create<WorkspaceState>()((set, get) => {
  // Serialize commands, not stale snapshots. A command sees the result of
  // earlier local writes and publishes only after the transaction commits.
  let tail = Promise.resolve();
  let pending = 0;
  let failed: (() => Promise<unknown>) | undefined;
  let channel: BroadcastChannel | undefined;
  function queue<T>(run: () => Promise<T>) {
    const result = tail.then(run);
    tail = result.then(
      () => undefined,
      () => undefined
    );
    return result;
  }

  async function refresh(additional: string[] | "all" = []) {
    const current = get();
    if (current.hydrated && additional.length === 0 && (await readRevision()) === current.revision)
      return;
    const loaded = Object.keys(current.tasksByBoard);
    const data = await readWorkspace(additional === "all" ? "all" : additional);
    if (current.revision !== data.revision && additional !== "all" && loaded.length) {
      Object.assign(data, await readWorkspace([...loaded, ...additional]));
    }
    const newer = current.revision !== data.revision;
    if (newer || !current.hydrated) {
      // A different writer invalidates local undo snapshots. Restoring them
      // blindly would silently remove that writer's changes.
      set({ ...data, history: {}, future: {}, hydrated: true, readFailed: false });
    } else {
      const missing = Object.keys(data.tasksByBoard).filter((id) => !current.tasksByBoard[id]);
      if (missing.length) set({ tasksByBoard: { ...data.tasksByBoard, ...current.tasksByBoard } });
    }
  }

  function reload(additional: string[] | "all" = []) {
    return queue(() => refresh(additional)).catch(() => {
      set({ readFailed: true });
    });
  }

  function notify(revision: number) {
    // Notifications are advisory. An unavailable channel must not turn a
    // committed change into a failed operation or invite a duplicate retry.
    try {
      if (channel) channel.postMessage(revision);
      else if (typeof window !== "undefined")
        localStorage.setItem("kanban.revision", String(revision));
    } catch {
      // Revision checks still guard writes and the focus listener refreshes.
    }
  }

  function save<T>(run: () => Promise<T>, retryable = false) {
    pending++;
    set({ saveStatus: "saving" });
    return queue(async () => {
      try {
        return await run();
      } catch (error) {
        if (error instanceof RevisionConflict) {
          await refresh().catch(() => {
            set({ readFailed: true });
          });
          toast.error(error.message);
        } else {
          if (retryable) failed = run;
          toast.error("Could not save changes", {
            description: "Check browser storage and try again.",
          });
        }
        throw error;
      } finally {
        pending--;
        set({ saveStatus: pending ? "saving" : failed ? "error" : "saved" });
      }
    });
  }

  async function snapshot(id: string): Promise<BoardData> {
    if (!get().tasksByBoard[id]) await refresh([id]);
    const board = get().boards.find((item) => item.id === id);
    if (!board || !get().tasksByBoard[id]) throw new RevisionConflict();
    return { board, tasks: get().tasksByBoard[id] };
  }

  function edit(
    id: string,
    label: string,
    mutate: Change,
    mode: "edit" | "create" | "undo" | "redo" | "restore" = "edit"
  ) {
    let expected: number | undefined;
    const execute = async (): Promise<void> => {
      const before = await snapshot(id);
      const { revision, history, future } = get();
      if (expected !== undefined && revision !== expected) throw new RevisionConflict();
      expected = revision;
      const changed = mutate(before);
      if (before === changed) return;
      const after =
        mode === "edit" || mode === "create" ? withTransitions(before, changed) : changed;
      let committed: number;
      try {
        committed = await commitBoard(revision, before, after);
      } catch (error) {
        // Adds commute. Replay once against the latest board, retaining the
        // original generated ID, and recompute its position under contention.
        if (error instanceof RevisionConflict && mode === "create" && !retried) {
          retried = true;
          expected = undefined;
          await refresh([id]);
          return execute();
        }
        throw error;
      }
      const past = history[id] ?? [];
      const ahead = future[id] ?? [];
      const action =
        mode === "undo" ? past.at(-1)?.label : mode === "redo" ? ahead.at(-1)?.label : label;
      set((state) => ({
        revision: committed,
        boards:
          before.board === after.board
            ? state.boards
            : state.boards.map((item) => (item.id === id ? after.board : item)),
        tasksByBoard: { ...state.tasksByBoard, [id]: after.tasks },
        history: {
          ...history,
          [id]: mode === "undo" ? past.slice(0, -1) : append(past, before, action ?? label),
        },
        future: {
          ...future,
          [id]:
            mode === "undo"
              ? append(ahead, before, action ?? label)
              : mode === "redo"
                ? ahead.slice(0, -1)
                : [],
        },
      }));
      notify(committed);
      trackEvent("board_edit");
    };
    let retried = false;
    void save(execute, true).catch(() => {
      /* save reports failures to the user */
    });
  }

  function metadata(id: string, label: string, change: (board: KanbanBoard) => KanbanBoard) {
    edit(id, label, (before) => ({
      ...before,
      board: { ...change(before.board), updatedAt: timestamp() },
    }));
  }

  async function insert(board: KanbanBoard, cards: KanbanTask[]) {
    const tasks = cards.map((task) => ({
      ...task,
      transitions: [transition(board, task.columnId, task.createdAt)],
    }));
    const revision = await commitBoard(get().revision, null, { board, tasks });
    set((state) => ({
      revision,
      boards: [...state.boards, board],
      tasksByBoard: { ...state.tasksByBoard, [board.id]: tasks },
    }));
    notify(revision);
    trackEvent("board_create");
    return board;
  }

  let hydration: Promise<void> | undefined;
  return {
    boards: [],
    tasksByBoard: {},
    history: {},
    future: {},
    hydrated: false,
    readFailed: false,
    revision: 0,
    saveStatus: "saved",

    hydrate: () => {
      if (hydration) return hydration;
      if (typeof window !== "undefined") {
        const changed = (revision: number) => {
          if (revision > get().revision) void reload();
        };
        try {
          if (typeof BroadcastChannel !== "undefined") {
            channel = new BroadcastChannel("kanban.workspace");
            channel.onmessage = (event) => changed(event.data);
          }
        } catch {
          // Some privacy modes block channel creation.
        }
        if (!channel) {
          window.addEventListener("storage", (event: StorageEvent) => {
            if (event.key === "kanban.revision") changed(Number(event.newValue));
          });
        }
        window.addEventListener("focus", () => {
          void reload();
        });
      }
      return (hydration = reload());
    },
    loadBoardTasks: (id) => (get().tasksByBoard[id] ? Promise.resolve() : reload([id])),
    loadAllTasks: () =>
      get().boards.every((board) => get().tasksByBoard[board.id])
        ? Promise.resolve()
        : reload("all"),
    flush: async () => {
      await tail;
      if (failed) throw new Error("Retry saving your changes before proceeding.");
    },
    retrySave: async () => {
      if (!failed || pending) return;
      const retry = failed;
      failed = undefined;
      await save(retry, true).catch(() => undefined);
    },

    addBoard: (name, options) =>
      save(async () => {
        const { columns, tasks } = instantiateTemplate(options?.template, options?.withSeedData);
        const now = timestamp();
        return insert(
          {
            id: generateBoardId(),
            name: name.trim() || "Untitled board",
            columns,
            createdAt: now,
            updatedAt: now,
          },
          tasks
        );
      }),
    duplicateBoard: (id) =>
      save(async () => {
        const { board, tasks } = await snapshot(id);
        const now = timestamp();
        return insert(
          {
            ...board,
            id: generateBoardId(),
            name: board.name + " (copy)",
            createdAt: now,
            updatedAt: now,
          },
          tasks.map((task) => ({ ...task, id: generateTaskId(), createdAt: now, updatedAt: now }))
        );
      }),
    renameBoard: (id, name) => {
      if (name.trim()) metadata(id, "Rename board", (board) => ({ ...board, name: name.trim() }));
    },
    updateAppearance: (id, patch) =>
      metadata(id, "Change appearance", (board) => ({ ...board, ...patch })),
    deleteBoard: (id) =>
      save(async () => {
        const before = await snapshot(id);
        const revision = await commitBoard(get().revision, before, null);
        const { boards, tasksByBoard, history, future } = get();
        const omit = <T>(values: Record<string, T>) => {
          const copy = { ...values };
          delete copy[id];
          return copy;
        };
        set({
          revision,
          boards: boards.filter((item) => item.id !== id),
          tasksByBoard: omit(tasksByBoard),
          history: omit(history),
          future: omit(future),
        });
        notify(revision);
        trackEvent("board_delete");
      }),

    undo: (id) => edit(id, "Undo", (before) => get().history[id]?.at(-1) ?? before, "undo"),
    redo: (id) => edit(id, "Redo", (before) => get().future[id]?.at(-1) ?? before, "redo"),
    restoreHistory: (id, index) => {
      const selected = get().history[id]?.[index];
      if (!selected) return;
      edit(
        id,
        "Restore snapshot",
        () => {
          if (!get().history[id]?.includes(selected)) throw new RevisionConflict();
          return selected;
        },
        "restore"
      );
    },

    addColumn: (id, title) => {
      if (!title.trim()) return;
      metadata(id, "Add column", (board) => ({
        ...board,
        columns: [
          ...board.columns,
          { id: generateColumnId(), title: title.trim(), countsAsDone: false },
        ],
      }));
    },
    updateColumn: (id, columnId, patch) =>
      metadata(id, "Edit column", (board) => ({
        ...board,
        columns: board.columns.map((column) =>
          column.id === columnId ? { ...column, ...patch } : column
        ),
      })),
    deleteColumn: (id, columnId, mode) =>
      edit(id, "Delete column", (before) => {
        const columns = before.board.columns.filter((column) => column.id !== columnId);
        if (!columns.length || columns.length === before.board.columns.length) return before;
        const fallback = columns[0].id;
        let order = before.tasks.length;
        const tasks =
          mode === "delete"
            ? before.tasks.filter((task) => task.columnId !== columnId)
            : before.tasks.map((task) =>
                task.columnId === columnId ? { ...task, columnId: fallback, order: order++ } : task
              );
        return { board: { ...before.board, columns, updatedAt: timestamp() }, tasks };
      }),
    reorderColumns: (id, from, to) =>
      metadata(id, "Reorder columns", (board) => {
        const columns = [...board.columns];
        const [moved] = columns.splice(from, 1);
        if (moved) columns.splice(to, 0, moved);
        return { ...board, columns };
      }),

    createTask: (id, input) => {
      const taskId = generateTaskId();
      const now = timestamp();
      edit(
        id,
        "Create card",
        (before) => ({
          ...before,
          tasks: [
            ...before.tasks,
            {
              ...input,
              id: taskId,
              createdAt: now,
              updatedAt: now,
              order: before.tasks.filter((task) => task.columnId === input.columnId).length,
            },
          ],
        }),
        "create"
      );
    },
    updateTask: (id, taskId, input, expected) =>
      edit(id, "Edit card", (before) => {
        const old = before.tasks.find((task) => task.id === taskId);
        if (!old || (expected && expected !== old.updatedAt)) throw new RevisionConflict();
        return {
          ...before,
          tasks: before.tasks.map((task) =>
            task.id === taskId
              ? {
                  ...task,
                  ...input,
                  id: task.id,
                  createdAt: task.createdAt,
                  transitions: task.transitions,
                  description: input.description,
                  dueDate: input.dueDate,
                  order: task.columnId === input.columnId ? task.order : before.tasks.length,
                  updatedAt: timestamp(),
                }
              : task
          ),
        };
      }),
    deleteTask: (id, taskId, expected) =>
      edit(id, "Delete card", (before) => {
        if (expected && expected !== before.tasks.find((task) => task.id === taskId)?.updatedAt)
          throw new RevisionConflict();
        return { ...before, tasks: before.tasks.filter((task) => task.id !== taskId) };
      }),
    archiveTask: (id, taskId, archived = true) =>
      edit(id, archived ? "Archive card" : "Restore card", (before) => ({
        ...before,
        tasks: before.tasks.map((task) =>
          task.id === taskId
            ? { ...task, archivedAt: archived ? timestamp() : undefined, updatedAt: timestamp() }
            : task
        ),
      })),
    setBoardTasks: (id, tasks) => {
      // A stale drag must never delete a card added during the gesture.
      const source = get().tasksByBoard[id];
      edit(id, "Move card", (before) => {
        const moved = new Map(tasks.map((task) => [task.id, task]));
        if (
          source !== before.tasks ||
          before.tasks.some((task) => !task.archivedAt && !moved.has(task.id))
        ) {
          throw new RevisionConflict();
        }
        return {
          ...before,
          tasks: before.tasks.map((task) => {
            const to = moved.get(task.id);
            if (
              !to ||
              task.archivedAt ||
              (task.order === to.order && task.columnId === to.columnId)
            )
              return task;
            return { ...task, columnId: to.columnId, order: to.order, updatedAt: to.updatedAt };
          }),
        };
      });
    },

    resetWorkspace: () => get().applyImport({ boards: [], tasksByBoard: {} }),
    applyImport: (data, expected = get().revision) =>
      save(async () => {
        const revision = await importWorkspace(data, expected);
        failed = undefined;
        set({
          boards: data.boards,
          tasksByBoard: data.tasksByBoard,
          history: {},
          future: {},
          revision,
        });
        notify(revision);
        trackEvent(data.boards.length ? "workspace_import" : "workspace_reset");
      }),
  };
});

export function selectHydrated(state: WorkspaceState) {
  return state.hydrated;
}
