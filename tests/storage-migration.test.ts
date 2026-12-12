import assert from "node:assert/strict";
import test from "node:test";
import "fake-indexeddb/auto";
import {
  exportWorkspace,
  readWorkspace,
  commitBoard,
  RevisionConflict,
  importWorkspace,
} from "../src/lib/storage";

test("v2 migration scopes repeated IDs, preserves the legacy welcome board, and rejects stale writes", async () => {
  const ids = ["welcome-board", "one", "two"];
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("kanban-board", 2);
    request.onupgradeneeded = () => {
      const boards = request.result.createObjectStore("boards", { keyPath: "id" });
      const tasks = request.result.createObjectStore("tasks");
      for (const id of ids) {
        boards.add({ id, name: id });
        tasks.put(
          [{ id: "guide", columnId: "Todo", title: id }],
          id === "welcome-board" ? "tasks" : id
        );
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  db.close();

  const initial = await readWorkspace("all");
  for (const id of ids) assert.equal(initial.tasksByBoard[id][0].title, id);
  const board = initial.boards.find((board) => board.id === "one")!;
  const before = { board, tasks: initial.tasksByBoard.one };
  const after = { ...before, tasks: [{ ...before.tasks[0], title: "Updated" }] };
  const revision = await commitBoard(initial.revision, before, after);
  await assert.rejects(commitBoard(initial.revision, before, null), RevisionConflict);
  await assert.rejects(importWorkspace(initial, initial.revision), RevisionConflict);
  const exported = await exportWorkspace();
  assert.equal(exported.boards.find((item) => item.id === "one")!.tasks[0].title, "Updated");
  assert.equal(exported.boards.find((item) => item.id === "two")!.tasks[0].title, "two");
  await commitBoard(revision, after, null);
  assert.deepEqual((await readWorkspace("all")).tasksByBoard.two, initial.tasksByBoard.two);
});
