import { createDefaultColumns, normalizeTaskOrder } from "@/lib/kanban";
import type {
  BoardColumn,
  KanbanBoard,
  KanbanTask,
  TaskPriority,
  WorkspaceExport,
} from "@/types/kanban";

const DB_NAME = "kanban-board";
const DB_VERSION = 2;
const TASK_STORE_NAME = "tasks";
const BOARD_STORE_NAME = "boards";
const LEGACY_TASKS_KEY = "tasks";
const LEGACY_DEFAULT_BOARD_ID = "welcome-board";

let dbPromise: Promise<IDBDatabase> | null = null;

function getDatabase(): Promise<IDBDatabase> {
  if (typeof indexedDB === "undefined") {
    return Promise.reject(new Error("IndexedDB is not available."));
  }

  if (!dbPromise) {
    dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);

      request.onerror = () => {
        reject(request.error ?? new Error("Failed to open IndexedDB."));
      };

      request.onupgradeneeded = () => {
        const db = request.result;

        if (!db.objectStoreNames.contains(TASK_STORE_NAME)) {
          db.createObjectStore(TASK_STORE_NAME);
        }

        if (!db.objectStoreNames.contains(BOARD_STORE_NAME)) {
          db.createObjectStore(BOARD_STORE_NAME, { keyPath: "id" });
        }
      };

      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => {
          db.close();
          dbPromise = null;
        };
        db.onclose = () => { dbPromise = null; };
        resolve(db);
      };
    }).catch((error) => {
      dbPromise = null;
      throw error;
    });
  }

  return dbPromise;
}

const PRIORITIES: TaskPriority[] = ["low", "medium", "high"];

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.length > 0;
}

function normalizeColumn(value: unknown): BoardColumn | null {
  if (typeof value !== "object" || value === null) return null;
  const record = value as Record<string, unknown>;
  if (!isNonEmptyString(record.id) || !isNonEmptyString(record.title)) return null;
  return {
    id: record.id,
    title: record.title,
    countsAsDone: record.countsAsDone === true,
  };
}

/**
 * Boards written by older versions of the app have no `columns`; give them
 * the legacy fixed set so their tasks (columnId Todo/InProgress/Done) still
 * resolve.
 */
export function normalizeBoard(value: unknown): KanbanBoard | null {
  if (typeof value !== "object" || value === null) return null;
  const record = value as Record<string, unknown>;
  if (!isNonEmptyString(record.id) || !isNonEmptyString(record.name)) return null;

  const columns = Array.isArray(record.columns)
    ? record.columns.map(normalizeColumn).filter((column): column is BoardColumn => !!column)
    : [];

  const timestamp = new Date().toISOString();

  return {
    id: record.id,
    name: record.name,
    columns: columns.length ? columns : createDefaultColumns(),
    createdAt: isNonEmptyString(record.createdAt) ? record.createdAt : timestamp,
    updatedAt: isNonEmptyString(record.updatedAt) ? record.updatedAt : timestamp,
  };
}

export function normalizeTask(value: unknown, columns: BoardColumn[]): KanbanTask | null {
  if (typeof value !== "object" || value === null) return null;
  const record = value as Record<string, unknown>;
  if (!isNonEmptyString(record.id) || !isNonEmptyString(record.title)) return null;

  const fallbackColumnId = columns[0]?.id;
  const columnId =
    isNonEmptyString(record.columnId) && columns.some((column) => column.id === record.columnId)
      ? record.columnId
      : fallbackColumnId;
  if (!columnId) return null;

  const timestamp = new Date().toISOString();

  return {
    id: record.id,
    columnId,
    title: record.title,
    description: isNonEmptyString(record.description) ? record.description : undefined,
    labels: Array.isArray(record.labels) ? record.labels.filter(isNonEmptyString) : [],
    order: typeof record.order === "number" ? record.order : 0,
    priority: PRIORITIES.includes(record.priority as TaskPriority)
      ? (record.priority as TaskPriority)
      : "medium",
    dueDate: isNonEmptyString(record.dueDate) ? record.dueDate : undefined,
    createdAt: isNonEmptyString(record.createdAt) ? record.createdAt : timestamp,
    updatedAt: isNonEmptyString(record.updatedAt) ? record.updatedAt : timestamp,
  };
}

export async function readBoards(): Promise<KanbanBoard[]> {
  const db = await getDatabase();
  return await new Promise<KanbanBoard[]>((resolve, reject) => {
    const transaction = db.transaction(BOARD_STORE_NAME, "readonly");
    const store = transaction.objectStore(BOARD_STORE_NAME);
    const request = store.getAll();

    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const raw = Array.isArray(request.result) ? request.result : [];
      const boards = raw
        .map(normalizeBoard)
        .filter((board): board is KanbanBoard => !!board);

      boards.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
      resolve(boards);
    };
  });
}

// A successful request can still be rolled back (e.g. at quota checks).
// Only acknowledge writes after the entire transaction commits.
async function writeTransaction(
  stores: string[],
  enqueue: (transaction: IDBTransaction) => void
): Promise<void> {
  const db = await getDatabase();
  return new Promise<void>((resolve, reject) => {
    const transaction = db.transaction(stores, "readwrite");
    transaction.oncomplete = () => resolve();
    transaction.onabort = () => reject(transaction.error ?? new Error("Storage write aborted."));
    try {
      enqueue(transaction);
    } catch (error) {
      // Synchronous failures like DataCloneError do not abort prior requests.
      transaction.abort();
      reject(error);
    }
  });
}

export function writeBoard(board: KanbanBoard): Promise<void> {
  return writeTransaction([BOARD_STORE_NAME], (tx) => {
    tx.objectStore(BOARD_STORE_NAME).put(board);
  });
}

export async function readStoredTasks(board: KanbanBoard): Promise<KanbanTask[] | null> {
  const db = await getDatabase();
  const raw = await new Promise<unknown>((resolve, reject) => {
    const transaction = db.transaction(TASK_STORE_NAME, "readonly");
    const store = transaction.objectStore(TASK_STORE_NAME);

    const request = store.get(board.id);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      if (Array.isArray(request.result)) {
        resolve(request.result);
        return;
      }

      if (board.id === LEGACY_DEFAULT_BOARD_ID) {
        // Very old installs stored the single board's tasks under a fixed key.
        const legacyRequest = store.get(LEGACY_TASKS_KEY);
        legacyRequest.onerror = () => reject(legacyRequest.error);
        legacyRequest.onsuccess = () =>
          resolve(Array.isArray(legacyRequest.result) ? legacyRequest.result : null);
      } else {
        resolve(null);
      }
    };
  });

  if (!Array.isArray(raw)) return null;

  const tasks = raw
    .map((task) => normalizeTask(task, board.columns))
    .filter((task): task is KanbanTask => !!task);

  return normalizeTaskOrder(tasks);
}

export function writeStoredTasks(boardId: string, tasks: KanbanTask[]): Promise<void> {
  return writeTransaction([TASK_STORE_NAME], (tx) => {
    tx.objectStore(TASK_STORE_NAME).put(tasks, boardId);
  });
}

export function deleteStoredBoard(boardId: string): Promise<void> {
  return writeTransaction([BOARD_STORE_NAME, TASK_STORE_NAME], (tx) => {
    tx.objectStore(BOARD_STORE_NAME).delete(boardId);
    tx.objectStore(TASK_STORE_NAME).delete(boardId);
  });
}

export function clearAllStoredData(): Promise<void> {
  return writeTransaction([BOARD_STORE_NAME, TASK_STORE_NAME], (tx) => {
    tx.objectStore(BOARD_STORE_NAME).clear();
    tx.objectStore(TASK_STORE_NAME).clear();
  });
}

export async function exportWorkspace(): Promise<WorkspaceExport> {
  const boards = await readBoards();
  const withTasks: WorkspaceExport["boards"] = [];

  for (const board of boards) {
    const tasks = await readStoredTasks(board);
    withTasks.push({ ...board, tasks: tasks ?? [] });
  }

  return {
    app: "kanban",
    version: 1,
    exportedAt: new Date().toISOString(),
    boards: withTasks,
  };
}

export type ParsedImport = {
  boards: KanbanBoard[];
  tasksByBoard: Record<string, KanbanTask[]>;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function validDates(record: Record<string, unknown>, fields: string[]) {
  return fields.every((field) => {
    const value = record[field];
    return value === undefined || (isNonEmptyString(value) && Number.isFinite(Date.parse(value)));
  });
}

/** Reject partial restores instead of silently dropping malformed entries. */
export function parseWorkspaceExport(raw: unknown): ParsedImport {
  if (!isRecord(raw) || raw.app !== "kanban" || !Array.isArray(raw.boards)) {
    throw new Error("Not a kanban backup file.");
  }
  if (raw.version !== 1) throw new Error("Unsupported kanban backup version.");
  if (!raw.boards.length) throw new Error("The backup file contains no boards.");

  const boards: KanbanBoard[] = [];
  const tasksByBoard: Record<string, KanbanTask[]> = {};

  for (const entry of raw.boards) {
    const board = normalizeBoard(entry);
    if (
      !board || !isRecord(entry) || !Array.isArray(entry.tasks) ||
      !board.name.trim() || !/^[a-zA-Z0-9_-]+$/.test(board.id) ||
      board.id in tasksByBoard || !validDates(entry, ["createdAt", "updatedAt"])
    ) {
      throw new Error("The backup contains an invalid or duplicate board.");
    }

    // Older boards can omit columns, but an explicit list must be complete.
    const ids = new Set(board.columns.map((column) => column.id));
    if (
      ids.size !== board.columns.length ||
      (entry.columns !== undefined && (
        !Array.isArray(entry.columns) || entry.columns.length !== board.columns.length ||
        entry.columns.some((column) => !isRecord(column) ||
          (column.countsAsDone !== undefined && typeof column.countsAsDone !== "boolean"))
      )) ||
      board.columns.some((column) => !column.id.trim() || !column.title.trim())
    ) {
      throw new Error("The backup contains an invalid or duplicate column.");
    }

    const tasks = entry.tasks.map((value: unknown) => {
      const task = normalizeTask(value, board.columns);
      if (
        !task || !isRecord(value) || !task.id.trim() || !task.title.trim() ||
        ids.has(task.id) || value.columnId !== task.columnId ||
        !validDates(value, ["createdAt", "updatedAt", "dueDate"]) ||
        (value.priority !== undefined && value.priority !== task.priority) ||
        (value.description !== undefined && typeof value.description !== "string") ||
        (value.order !== undefined && !Number.isFinite(value.order)) ||
        (value.labels !== undefined && (!Array.isArray(value.labels) || !value.labels.every(isNonEmptyString)))
      ) {
        throw new Error("The backup contains an invalid or duplicate card.");
      }
      ids.add(task.id);
      return task;
    });
    boards.push(board);
    tasksByBoard[board.id] = normalizeTaskOrder(tasks);
  }

  return { boards, tasksByBoard };
}

export function importWorkspace(data: ParsedImport): Promise<void> {
  return writeTransaction([BOARD_STORE_NAME, TASK_STORE_NAME], (tx) => {
    const boards = tx.objectStore(BOARD_STORE_NAME);
    const tasks = tx.objectStore(TASK_STORE_NAME);
    boards.clear();
    tasks.clear();
    for (const board of data.boards) {
      boards.add(board);
      tasks.add(data.tasksByBoard[board.id], board.id);
    }
  });
}
