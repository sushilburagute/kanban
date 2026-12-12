import assert from "node:assert/strict";
import test from "node:test";
import "fake-indexeddb/auto";
import { useWorkspaceStore } from "../src/store/workspace";
import {
  exportWorkspace,
  parseWorkspaceExport,
  readWorkspace,
  commitBoard,
} from "../src/lib/storage";

const state = useWorkspaceStore.getState;
const input = { title: "Write a post", columnId: "Todo", priority: "medium", labels: [] } as const;

test("a stale tab safely rebases a new card without overwriting persisted cards", async () => {
  await state().hydrate();
  const board = await state().addBoard("Parallel");
  const time = new Date().toISOString();
  await commitBoard(
    state().revision,
    { board, tasks: [] },
    {
      board,
      tasks: [{ ...input, labels: [], id: "remote", createdAt: time, updatedAt: time, order: 0 }],
    }
  );
  state().createTask(board.id, { ...input, title: "Second card", labels: [] });
  await state().flush();
  const cards = (await readWorkspace("all")).tasksByBoard[board.id];
  assert.equal(cards.length, 2);
  assert.deepEqual(cards.map((task) => task.order).sort(), [0, 1]);
  assert.ok(cards.some((task) => task.id === "remote"));
});

test("editing one card writes only that row, and failed writes stay retryable", async () => {
  const board = await state().addBoard("Demo", { withSeedData: true });
  const tasks = () => state().tasksByBoard[board.id];
  const original = tasks();
  const [task] = original;
  const old = IDBObjectStore.prototype.put;
  let writes = 0;
  try {
    IDBObjectStore.prototype.put = function (value, key) {
      if (this.name === "cards" && ++writes === 1)
        throw new DOMException("Quota exceeded", "QuotaExceededError");
      return old.call(this, value, key);
    };
    state().updateTask(board.id, task.id, { ...task, title: "Changed" });
    await assert.rejects(state().flush(), /Retry/);
    assert.equal(state().saveStatus, "error");
    assert.equal(tasks(), original);
    await state().retrySave();
    assert.equal(writes, 2);
    assert.equal(tasks()[0].title, "Changed");
    assert.equal(tasks()[1], original[1]);
    assert.equal(state().saveStatus, "saved");
  } finally {
    IDBObjectStore.prototype.put = old;
  }
});

test("recurring card transitions, history and archive survive export and restoration", async () => {
  const board = await state().addBoard("Recurrence");
  const id = board.id;
  const tasks = () => state().tasksByBoard[id];
  state().updateAppearance(id, { accent: "#abc123", icon: "star" });
  state().updateColumn(id, "Todo", { wipLimit: 2 });
  state().createTask(id, {
    ...input,
    labels: [],
    dueDate: "2028-01-31T00:00:00.000Z",
    recurrence: "monthly",
    subtasks: [{ id: "proof", title: "Proofread", done: true }],
  });
  await state().flush();
  const [original] = tasks();
  state().setBoardTasks(id, [{ ...original, columnId: "Done" }]);
  await state().flush();
  assert.equal(tasks().length, 2);
  assert.deepEqual(
    tasks()[0].transitions?.map((item) => item.done),
    [false, true]
  );
  assert.equal(tasks()[0].recurrence, undefined);
  assert.equal(tasks()[1].dueDate, "2028-02-29T00:00:00.000Z");
  assert.equal(tasks()[1].subtasks?.[0].done, false);
  state().undo(id);
  await state().flush();
  assert.deepEqual(tasks(), [original]);
  state().redo(id);
  await state().flush();
  assert.equal(tasks().length, 2);
  state().archiveTask(id, original.id);
  await state().flush();
  assert.ok(tasks()[0].archivedAt);
  state().deleteColumn(id, "Todo", "move");
  await state().flush();
  assert.equal(tasks()[1].columnId, "InProgress");
  state().undo(id);
  await state().flush();
  assert.equal(tasks()[1].columnId, "Todo");
  const data = parseWorkspaceExport(JSON.parse(JSON.stringify(await exportWorkspace())));
  const recovered = data.boards.find((b) => b.id === id)!;
  assert.equal(recovered.columns[0].wipLimit, 2);
  assert.equal(recovered.accent, "#abc123");
  assert.ok(data.tasksByBoard[id].find((task) => task.id === original.id)?.archivedAt);
  state().restoreHistory(id, 0);
  await state().flush();
  assert.equal(tasks().length, 0);
  assert.equal((await readWorkspace([id])).tasksByBoard[id].length, 0);
});
