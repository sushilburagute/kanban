import assert from "node:assert/strict";
import test from "node:test";
import {
  cardRows,
  dailyAgenda,
  dayOffset,
  monthGrid,
  summarizeFlow,
} from "../src/lib/workspace-overview";
import type { KanbanBoard, KanbanTask } from "../src/types/kanban";

const dates = { createdAt: "2026-12-01", updatedAt: "2026-12-01" };
const board: KanbanBoard = {
  id: "journal",
  name: "Journal",
  ...dates,
  columns: [
    { id: "notes", title: "Notes", countsAsDone: false },
    { id: "filed", title: "Filed", countsAsDone: true },
  ],
};
const task: KanbanTask = {
  id: "meeting",
  title: "Meeting",
  columnId: "notes",
  priority: "high",
  labels: [],
  order: 0,
  ...dates,
};

test("agenda removes archived and completed cards and never duplicates high priorities", () => {
  const tasks = [
    { ...task, dueDate: "2026-12-24" },
    { ...task, id: "now", dueDate: "2026-12-25" },
    { ...task, id: "next", dueDate: "2027-01-01" },
    { ...task, id: "later", dueDate: "2027-01-02" },
    { ...task, id: "undated" },
    { ...task, id: "low", priority: "low" as const },
    { ...task, id: "past", archivedAt: "2026-12-24" },
    { ...task, id: "filed", dueDate: "2026-12-23", columnId: "filed" },
  ];
  const groups = dailyAgenda(cardRows([board], { journal: tasks }), "2026-12-25");
  assert.deepEqual(
    Object.values(groups).map((group) => group.map((row) => row.task.id)),
    [["meeting"], ["now"], ["next"], ["later", "undated"]]
  );
});

test("calendar respects leap days, year boundaries and Monday starts", () => {
  assert.equal(dayOffset("2024-03-01", -1), "2024-02-29");
  assert.equal(monthGrid("2027-01-01")[0], "2026-12-28");
  assert.equal(monthGrid("2027-02-21")[0], "2027-02-01");
  assert.equal(monthGrid("2024-03-31").length, 42);
});

test("flow counts recorded reopenings followed by completion, ignoring initial done states", () => {
  const at = (day: number) => new Date(2026, 11, day, 12).toISOString();
  const cards = [
    {
      ...task,
      archivedAt: at(7),
      transitions: [
        { columnId: "filed", done: true, at: at(1) },
        { columnId: "notes", done: false, at: at(2) },
        { columnId: "notes", done: true, at: at(3) },
        { columnId: "filed", done: true, at: at(4) },
        { columnId: "notes", done: false, at: at(5) },
        { columnId: "filed", done: true, at: at(6) },
      ],
    },
    { ...task, id: "old" },
  ];
  const { visits, completions } = summarizeFlow([board], { journal: cards }, "2026-12-07");
  assert.deepEqual(
    completions.map(([, n]) => n),
    [0, 0, 1, 0, 0, 1, 0]
  );
  assert.equal(visits[0].count, 2);
  assert.equal(
    visits[0].averageMs,
    (Date.parse(at(4)) - Date.parse(at(2)) + Date.parse(at(6)) - Date.parse(at(5))) / 2
  );
  assert.equal(visits[1].count, 2);
});
