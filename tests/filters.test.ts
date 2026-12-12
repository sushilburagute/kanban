import assert from "node:assert/strict";
import test from "node:test";

import {
  parseSavedViews,
  EMPTY_FILTER,
  filterTasks,
  isFilterActive,
  localDateKey,
  type BoardFilter,
} from "../src/lib/filters";
import { createSeedTasks, fromDateInputValue } from "../src/lib/kanban";

const [base] = createSeedTasks();
const today = "2026-12-29";
const done = new Set(["published", "approved"]);
const tasks = [
  { ...base, id: "yesterday", dueDate: fromDateInputValue("2026-12-28") },
  { ...base, id: "today", dueDate: fromDateInputValue(today) },
  { ...base, id: "tomorrow", dueDate: fromDateInputValue("2026-12-30") },
  { ...base, id: "seventh", dueDate: fromDateInputValue("2027-01-05") },
  { ...base, id: "eighth", dueDate: fromDateInputValue("2027-01-06") },
  { ...base, id: "missing", dueDate: undefined },
  { ...base, id: "invalid", dueDate: "bad date" },
  { ...base, id: "finished", columnId: "published", dueDate: fromDateInputValue("2026-12-28") },
  { ...base, id: "reviewed", columnId: "approved", dueDate: fromDateInputValue(today) },
];

function ids(filter: Partial<BoardFilter>) {
  return filterTasks(tasks, { ...EMPTY_FILTER, ...filter }, done, today).map((task) => task.id);
}

test("the local calendar date stays fixed throughout the day", () => {
  assert.equal(localDateKey(new Date(2026, 11, 29, 0, 1)), today);
  assert.equal(localDateKey(new Date(2026, 11, 29, 23, 59)), today);
});

test("deadlines exclude completed columns and handle year boundaries", () => {
  assert.deepEqual(ids({ due: "overdue" }), ["yesterday"]);
  assert.deepEqual(ids({ due: "today" }), ["today"]);
  assert.deepEqual(ids({ due: "week" }), ["tomorrow", "seventh"]);
  assert.deepEqual(ids({ due: "none" }), ["missing", "invalid"]);
});

test("date filters compose with search, priority and labels, and clear without reordering", () => {
  assert.equal(isFilterActive({ ...EMPTY_FILTER, due: "today" }), true);
  assert.deepEqual(ids({ due: "today", query: " TOUR ", priorities: ["high"], label: "Guide" }), [
    "today",
  ]);
  assert.deepEqual(ids({ due: "today", priorities: ["low"] }), []);
  assert.deepEqual(ids({ due: "today", label: "Other" }), []);
  assert.equal(isFilterActive(EMPTY_FILTER), false);
  assert.equal(filterTasks(tasks, EMPTY_FILTER, done, today), tasks);
});

test("saved views reject malformed preferences while keeping usable views", () => {
  const valid = {
    name: "Due today",
    filter: { query: "", label: null, due: "today", priorities: ["high"] },
  };
  assert.deepEqual(parseSavedViews(null), []);
  assert.deepEqual(parseSavedViews("{"), []);
  assert.deepEqual(
    parseSavedViews(
      JSON.stringify([
        null,
        valid,
        { name: "bad", filter: { ...valid.filter, priorities: ["urgent"] } },
      ])
    ),
    [valid]
  );
});

test("checklist text participates in card search", () => {
  const card = { ...base, subtasks: [{ id: "step", title: "Verify dates", done: false }] };
  assert.deepEqual(filterTasks([card], { ...EMPTY_FILTER, query: "VERIFY DATES" }, done, today), [
    card,
  ]);
});
