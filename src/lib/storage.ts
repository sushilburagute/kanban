import { createDefaultColumns, normalizeTaskOrder } from "@/lib/kanban";
import type {
  BoardColumn,
  KanbanBoard,
  KanbanTask,
  TaskPriority,
  WorkspaceExport,
} from "@/types/kanban";

const DB_NAME = "kanban-board";
const DB_VERSION = 3;
const STORES = ["boards", "cards", "metadata"];
let dbPromise: Promise<IDBDatabase> | null = null;

// The upgrade transaction rolls back the entire migration if even one card
// cannot be copied. Keep legacy IDs scoped by board, including guide cards.
function upgrade(db: IDBDatabase, tx: IDBTransaction) {
  const hasBoards = db.objectStoreNames.contains("boards");
  const boards = hasBoards
    ? tx.objectStore("boards")
    : db.createObjectStore("boards", { keyPath: "id" });
  const cards = db.createObjectStore("cards", { keyPath: ["boardId", "id"] });
  cards.createIndex("byBoard", "boardId");
  cards.createIndex("byColumn", ["boardId", "columnId", "order"]);
  db.createObjectStore("metadata");
  if (!db.objectStoreNames.contains("tasks")) return;
  const legacy = tx.objectStore("tasks");
  const entries = boards.getAll();
  entries.onsuccess = () => {
    const columns = new Map<IDBValidKey, BoardColumn[]>();
    for (const entry of entries.result) {
      const board = normalizeBoard(entry);
      if (!board) return tx.abort();
      columns.set(board.id, board.columns);
      boards.put(board);
    }
    const cursor = legacy.openCursor();
    cursor.onsuccess = () => {
      const entry = cursor.result;
      if (!entry) {
        db.deleteObjectStore("tasks");
        return;
      }
      const copy = (id: IDBValidKey) => {
        if (!Array.isArray(entry.value)) return tx.abort();
        const tasks: KanbanTask[] = [];
        for (const value of entry.value) {
          const task = normalizeTask(value, columns.get(id)!);
          if (!task) return tx.abort();
          tasks.push(task);
        }
        for (const task of normalizeTaskOrder(tasks)) cards.add({ ...task, boardId: id });
        entry.continue();
      };
      if (columns.has(entry.key)) return copy(entry.key);
      if (entry.key !== "tasks") return entry.continue();
      if (!hasBoards) {
        const board = normalizeBoard({ id: "welcome-board", name: "My board" })!;
        boards.add(board);
        columns.set(board.id, board.columns);
      } else if (!columns.has("welcome-board")) return entry.continue();
      const modern = legacy.getKey("welcome-board");
      modern.onsuccess = () => (modern.result ? entry.continue() : copy("welcome-board"));
    };
  };
}

function getDatabase(): Promise<IDBDatabase> {
  if (typeof indexedDB === "undefined")
    return Promise.reject(new Error("IndexedDB is not available."));
  if (!dbPromise) {
    dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      let blocked = false;
      request.onblocked = () => {
        blocked = true;
        reject(new Error("Close older Kanban tabs and reload to finish upgrading."));
      };
      request.onerror = () => reject(request.error);
      request.onupgradeneeded = () => upgrade(request.result, request.transaction!);
      request.onsuccess = () => {
        const db = request.result;
        if (blocked) return db.close();
        db.onversionchange = () => {
          db.close();
          dbPromise = null;
        };
        db.onclose = () => {
          dbPromise = null;
        };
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
    ...(typeof record.wipLimit === "number" && { wipLimit: record.wipLimit }),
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
    icon: isNonEmptyString(record.icon) ? record.icon : undefined,
    accent: isNonEmptyString(record.accent) ? record.accent : undefined,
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
    archivedAt: isNonEmptyString(record.archivedAt) ? record.archivedAt : undefined,
    subtasks: Array.isArray(record.subtasks)
      ? record.subtasks.map(({ id, title, done }) => ({ id, title, done }))
      : undefined,
    recurrence:
      record.recurrence === "daily" ||
      record.recurrence === "weekly" ||
      record.recurrence === "monthly"
        ? record.recurrence
        : undefined,
    transitions: Array.isArray(record.transitions)
      ? record.transitions.map(({ columnId, at, done }) => ({ columnId, at, done }))
      : undefined,
    dueDate: isNonEmptyString(record.dueDate) ? record.dueDate : undefined,
    createdAt: isNonEmptyString(record.createdAt) ? record.createdAt : timestamp,
    updatedAt: isNonEmptyString(record.updatedAt) ? record.updatedAt : timestamp,
  };
}

export class RevisionConflict extends Error {
  constructor() {
    super("This workspace changed in another tab. Review the latest version before trying again.");
  }
}

export type WorkspaceRead = ParsedImport & { revision: number };

/** Read the metadata and selected cards at the same logical instant. */
export async function readWorkspace(load: "all" | string[] = []): Promise<WorkspaceRead> {
  const db = await getDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORES, "readonly");
    const revision = tx.objectStore("metadata").get("revision");
    const records = tx.objectStore("boards").getAll();
    const cards = tx.objectStore("cards").index("byBoard");
    const boards: KanbanBoard[] = [];
    const tasksByBoard: Record<string, KanbanTask[]> = {};
    tx.onabort = () => reject(tx.error ?? new Error("Could not read the workspace."));
    tx.oncomplete = () => resolve({ revision: revision.result ?? 0, boards, tasksByBoard });
    records.onsuccess = () => {
      for (const entry of records.result) {
        const board = normalizeBoard(entry);
        if (!board || board.id in Object.prototype) return tx.abort();
        boards.push(board);
        if (load !== "all" && !load.includes(board.id)) continue;
        const request = cards.getAll(board.id);
        request.onsuccess = () => {
          const tasks: KanbanTask[] = [];
          for (const row of request.result) {
            const task = normalizeTask(row, board.columns);
            if (!task) return tx.abort();
            tasks.push(task);
          }
          tasksByBoard[board.id] = normalizeTaskOrder(tasks);
        };
      }
      boards.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    };
  });
}

export async function readRevision(): Promise<number> {
  const db = await getDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("metadata", "readonly");
    const request = tx.objectStore("metadata").get("revision");
    tx.oncomplete = () => resolve(request.result ?? 0);
    tx.onabort = () => reject(tx.error);
  });
}

export async function readBoards() {
  return (await readWorkspace()).boards;
}

export async function readStoredTasks(board: KanbanBoard) {
  return (await readWorkspace([board.id])).tasksByBoard[board.id] ?? null;
}

// Compare and increment inside the same readwrite transaction as all data
// changes. Two tabs cannot both successfully commit against the same revision.
async function writeTransaction(
  expected: number | undefined,
  enqueue: (tx: IDBTransaction) => void
): Promise<number> {
  const db = await getDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORES, "readwrite");
    const meta = tx.objectStore("metadata");
    const current = meta.get("revision");
    let revision = 0;
    tx.oncomplete = () => resolve(revision);
    tx.onabort = () => reject(tx.error ?? new Error("Storage write aborted."));
    current.onsuccess = () => {
      try {
        revision = current.result ?? 0;
        if (expected !== undefined && revision !== expected) throw new RevisionConflict();
        enqueue(tx);
        meta.put(++revision, "revision");
      } catch (error) {
        // DataCloneError and similar synchronous errors don't abort prior work.
        tx.abort();
        reject(error);
      }
    };
  });
}

function clearCards(tx: IDBTransaction, boardId: string) {
  const cards = tx.objectStore("cards");
  // Task IDs are strings. [] sorts after every string under IndexedDB ordering.
  cards.delete(IDBKeyRange.bound([boardId], [boardId, []]));
}

export type BoardData = { board: KanbanBoard; tasks: KanbanTask[] };

/** Only persist rows whose immutable task references actually changed. */
export function commitBoard(expected: number, before: BoardData | null, after: BoardData | null) {
  return writeTransaction(expected, (tx) => {
    const boards = tx.objectStore("boards");
    const cards = tx.objectStore("cards");
    if (!after && before) {
      boards.delete(before.board.id);
      clearCards(tx, before.board.id);
      return;
    }
    if (!after || (before && before.board.id !== after.board.id))
      throw new Error("Invalid board change.");
    if (!before) boards.add(after.board);
    else if (after.board !== before.board) boards.put(after.board);
    if (before?.tasks === after.tasks) return;
    const previous = new Map(before?.tasks.map((task) => [task.id, task]));
    const boardId = after.board.id;
    for (const task of after.tasks) {
      if (previous.get(task.id) !== task) cards.put({ ...task, boardId });
      previous.delete(task.id);
    }
    for (const id of previous.keys()) cards.delete([boardId, id]);
  });
}

export function writeBoard(board: KanbanBoard) {
  return writeTransaction(undefined, (tx) => {
    tx.objectStore("boards").put(board);
  });
}

export function writeStoredTasks(boardId: string, tasks: KanbanTask[]) {
  return writeTransaction(undefined, (tx) => {
    clearCards(tx, boardId);
    for (const task of tasks) tx.objectStore("cards").add({ ...task, boardId });
  });
}

export function clearAllStoredData(expected?: number) {
  return importWorkspace({ boards: [], tasksByBoard: {} }, expected);
}

export async function exportWorkspace(): Promise<WorkspaceExport> {
  const { boards, tasksByBoard } = await readWorkspace("all");
  return {
    app: "kanban",
    version: 1,
    exportedAt: new Date().toISOString(),
    boards: boards.map((board) => ({ ...board, tasks: tasksByBoard[board.id] })),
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
      !board ||
      !isRecord(entry) ||
      !Array.isArray(entry.tasks) ||
      !board.name.trim() ||
      !/^[a-zA-Z0-9_-]+$/.test(board.id) ||
      (entry.icon !== undefined && (!isNonEmptyString(entry.icon) || entry.icon.length > 64)) ||
      (entry.accent !== undefined &&
        (!isNonEmptyString(entry.accent) || !/^#[a-f0-9]{6}$/i.test(entry.accent))) ||
      board.id in tasksByBoard ||
      !validDates(entry, ["createdAt", "updatedAt"])
    ) {
      throw new Error("The backup contains an invalid or duplicate board.");
    }

    // Older boards can omit columns, but an explicit list must be complete.
    const ids = new Set(board.columns.map((column) => column.id));
    if (
      ids.size !== board.columns.length ||
      (entry.columns !== undefined &&
        (!Array.isArray(entry.columns) ||
          entry.columns.length !== board.columns.length ||
          entry.columns.some(
            (column) =>
              !isRecord(column) ||
              (column.wipLimit !== undefined &&
                (typeof column.wipLimit !== "number" ||
                  !Number.isSafeInteger(column.wipLimit) ||
                  column.wipLimit < 1)) ||
              (column.countsAsDone !== undefined && typeof column.countsAsDone !== "boolean")
          ))) ||
      board.columns.some((column) => !column.id.trim() || !column.title.trim())
    ) {
      throw new Error("The backup contains an invalid or duplicate column.");
    }

    const tasks = entry.tasks.map((value: unknown) => {
      if (
        !isRecord(value) ||
        (value.subtasks !== undefined &&
          (!Array.isArray(value.subtasks) ||
            value.subtasks.some(
              (part) =>
                !isRecord(part) ||
                !isNonEmptyString(part.id) ||
                !isNonEmptyString(part.title) ||
                typeof part.done !== "boolean"
            ) ||
            new Set(value.subtasks.map((part) => part.id)).size !== value.subtasks.length)) ||
        (value.transitions !== undefined &&
          (!Array.isArray(value.transitions) ||
            value.transitions.some(
              (item) =>
                !isRecord(item) ||
                !isNonEmptyString(item.columnId) ||
                !isNonEmptyString(item.at) ||
                !validDates(item, ["at"]) ||
                typeof item.done !== "boolean"
            )))
      )
        throw new Error("The backup contains invalid checklist or history entries.");
      const task = normalizeTask(value, board.columns);
      if (
        !task ||
        !isRecord(value) ||
        !task.id.trim() ||
        !task.title.trim() ||
        ids.has(task.id) ||
        value.columnId !== task.columnId ||
        !validDates(value, ["createdAt", "updatedAt", "dueDate", "archivedAt"]) ||
        value.recurrence !== task.recurrence ||
        (value.priority !== undefined && value.priority !== task.priority) ||
        (value.description !== undefined && typeof value.description !== "string") ||
        (value.order !== undefined && !Number.isFinite(value.order)) ||
        (value.labels !== undefined &&
          (!Array.isArray(value.labels) || !value.labels.every(isNonEmptyString)))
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

export function importWorkspace(data: ParsedImport, expected?: number) {
  return writeTransaction(expected, (tx) => {
    const boards = tx.objectStore("boards");
    const cards = tx.objectStore("cards");
    boards.clear();
    cards.clear();
    for (const board of data.boards) {
      boards.add(board);
      for (const task of data.tasksByBoard[board.id]) cards.add({ ...task, boardId: board.id });
    }
  });
}
