import assert from "node:assert/strict";
import test from "node:test";
import "fake-indexeddb/auto";

import {
  exportWorkspace,
  importWorkspace,
  parseWorkspaceExport,
  readBoards,
  writeBoard,
  writeStoredTasks,
} from "../src/lib/storage";

const card = { id: "one", columnId: "Todo", title: "Test restore" };
const board = { id: "first", name: "First board", tasks: [card] };
const backup = { app: "kanban", version: 1, boards: [board] };

test("legacy columns and repeated starter IDs on separate boards survive restore", async () => {
  const data = parseWorkspaceExport({
    ...backup,
    boards: [board, { ...board, id: "second" }],
  });
  assert.equal(data.boards[0].columns[0].id, "Todo");
  await importWorkspace(data);
  const exported = await exportWorkspace();
  assert.deepEqual(parseWorkspaceExport(exported), data);
  await importWorkspace(parseWorkspaceExport(backup));
  assert.deepEqual(
    (await readBoards()).map(({ id }) => id),
    ["first"]
  );
});

test("invalid data cannot silently turn a restore into a partial replacement", () => {
  assert.throws(() => parseWorkspaceExport({ ...backup, version: 2 }), /version/);
  assert.throws(() => parseWorkspaceExport({ ...backup, boards: [] }), /no boards/);
  const column = { id: "Todo", title: "To do" };
  for (const invalid of [
    null,
    board,
    { id: "__proto__" },
    { id: "../stats" },
    { tasks: undefined },
    { columns: [] },
    { accent: "not-a-color" },
    { columns: [{ ...column, wipLimit: 0 }] },
    { tasks: [{ ...card, recurrence: "invalid" }] },
    { tasks: [{ ...card, subtasks: [null] }] },
    { tasks: [{ ...card, transitions: [{ columnId: "Done", at: "invalid", done: true }] }] },
    { tasks: [{ ...card, archivedAt: "invalid" }] },
    { columns: [column, column] },
    { columns: [column, null] },
    { tasks: [card, null] },
    { tasks: [card, card] },
    { tasks: [{ ...card, columnId: "missing" }] },
    { tasks: [{ ...card, dueDate: "invalid" }] },
    { tasks: [{ ...card, labels: ["work", false] }] },
  ]) {
    const entry = invalid && { ...board, id: "second", ...invalid };
    assert.throws(() => parseWorkspaceExport({ ...backup, boards: [board, entry] }));
  }
});

test("both stores roll back on asynchronous and synchronous write failures", async () => {
  await importWorkspace(parseWorkspaceExport(backup));
  const original = (await exportWorkspace()).boards;
  const data = parseWorkspaceExport({ ...backup, boards: [{ ...board, id: "replacement" }] });

  // Duplicate add() fails after clear() and the first inserts have run.
  await assert.rejects(importWorkspace({ ...data, boards: [...data.boards, ...data.boards] }));
  assert.deepEqual((await exportWorkspace()).boards, original);

  // A non-cloneable value throws immediately while queuing the task write.
  Object.assign(data.tasksByBoard.replacement[0], { invalid: () => null });
  await assert.rejects(importWorkspace(data), { name: "DataCloneError" });
  assert.deepEqual((await exportWorkspace()).boards, original);
});

test("unavailable IndexedDB rejects reads and writes", async () => {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, "indexedDB")!;
  Object.defineProperty(globalThis, "indexedDB", { value: undefined, configurable: true });
  try {
    const data = parseWorkspaceExport(backup);
    await assert.rejects(readBoards(), /not available/);
    await assert.rejects(writeBoard(data.boards[0]), /not available/);
    await assert.rejects(writeStoredTasks(board.id, []), /not available/);
    await assert.rejects(importWorkspace(data), /not available/);
  } finally {
    Object.defineProperty(globalThis, "indexedDB", descriptor);
  }
});
