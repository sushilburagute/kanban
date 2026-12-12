import "fake-indexeddb/auto";
import test from "node:test";
import assert from "node:assert/strict";
import { parsePortable, serialize } from "../src/lib/portable";
import { readRecovery, recoveryDates, remember, clearRecovery } from "../src/lib/recovery";
import { pushFile, type LinkedFile } from "../src/lib/file-sync";
import { createDefaultColumns, createSeedTasks } from "../src/lib/kanban";
import type { WorkspaceExport } from "../src/types/kanban";

const now = new Date().toISOString();
const data: WorkspaceExport = {
  app: "kanban",
  version: 1,
  exportedAt: now,
  boards: [
    {
      id: "sample",
      name: "A",
      columns: createDefaultColumns(),
      createdAt: now,
      updatedAt: now,
      tasks: createSeedTasks(),
    },
  ],
};

test("portable exports preserve tasks and completion, JSON preserves all fields", () => {
  for (const format of ["csv", "md", "json"] as const) {
    const parsed = parsePortable(serialize(data, format), format);
    const board = parsed.boards[0];
    const cards = parsed.tasksByBoard[board.id];
    assert.equal(cards.length, 6);
    assert.equal(
      cards.filter((t) => board.columns.find((c) => c.id === t.columnId)?.countsAsDone).length,
      2
    );
    if (format === "json")
      assert.deepEqual(JSON.parse(JSON.stringify(cards)), data.boards[0].tasks);
  }
});

test("imports handle quotes and reject malformed rows", () => {
  const parsed = parsePortable('title,description\n"Review, ship","line one\nline two"', "csv");
  assert.equal(Object.values(parsed.tasksByBoard)[0][0].description, "line one\nline two");
  assert.throws(() => parsePortable("title,due\nPlan,2025-02-30", "csv"));
  assert.throws(() => parsePortable("- [ ] Plan\nBad row", "md"));
  const copy = structuredClone(data);
  copy.boards[0].tasks[0].title = "=1+2";
  assert.match(serialize(copy, "csv"), /'=1\+2/);
});

test("recovery stores one snapshot per day and keeps seven", async () => {
  for (let day = 10; day <= 18; day++)
    await remember({ ...data, exportedAt: "2026-02-" + day + "T12:00:00Z" });
  await remember({ ...data, exportedAt: "2026-02-18T19:00:00Z" });
  assert.equal((await recoveryDates()).length, 7);
  assert.equal((await readRecovery("2026-02-18")).exportedAt, "2026-02-18T12:00:00Z");
  await clearRecovery();
  assert.deepEqual(await recoveryDates(), []);
});

test("manual file sync refuses externally modified files before opening the writer", async () => {
  let written = "";
  const handle = {
    getFile: async () => new File([written], "test.json"),
    createWritable: async () => ({
      write: async (text: string) => {
        written = text;
      },
      close: async () => {},
    }),
  } as unknown as FileSystemFileHandle;
  const file: LinkedFile = { handle, text: "" };
  const saved = await pushFile(file, data);
  assert.deepEqual(JSON.parse(written), data);
  written = "another device";
  await assert.rejects(pushFile(saved, data), /file changed/);
  assert.equal(written, "another device");
});
