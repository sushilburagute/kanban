import Papa from "papaparse";
import type { WorkspaceExport } from "@/types/kanban";
import { generateBoardId, generateColumnId, generateTaskId } from "./kanban";
import { parseWorkspaceExport } from "./storage";

export type Format = "json" | "csv" | "md";

export function serialize(data: WorkspaceExport, format: Format) {
  if (format === "json") return JSON.stringify(data, null, 2);
  const rows = data.boards.flatMap((board) =>
    board.columns.flatMap((column) =>
      board.tasks
        .filter((task) => task.columnId === column.id)
        .sort((a, b) => a.order - b.order)
        .map((task) => ({
          board: board.name,
          column: column.title,
          title: task.title,
          description: task.description ?? "",
          priority: task.priority,
          due: task.dueDate?.slice(0, 10) ?? "",
          labels: task.labels.join(", "),
          done: column.countsAsDone,
          archived: !!task.archivedAt,
        }))
    )
  );
  if (!rows.length) throw new Error("No cards to export. Use JSON to preserve empty boards.");
  if (format === "csv") return Papa.unparse(rows, { escapeFormulae: true });
  const line = (value: string) => value.replace(/[\r\n]+/g, " ").replace(/</g, "&lt;");
  let previous = "";
  return rows
    .map((row) => {
      const heading = "# " + line(row.board) + "\n## " + line(row.column);
      const prefix = heading === previous ? "" : heading + "\n";
      previous = heading;
      return prefix + "- [" + (row.done ? "x" : " ") + "] " + line(row.title);
    })
    .join("\n");
}

type Row = Record<string, string>;

function markdownRows(content: string) {
  let board = "Imported",
    column = "";
  const rows: Row[] = [];
  for (const raw of content.split(/\r?\n/)) {
    const line = raw.trim().replaceAll("&lt;", "<");
    if (!line) continue;
    if (line.startsWith("# ")) {
      board = line.slice(2);
      column = "";
      continue;
    }
    if (line.startsWith("## ")) {
      column = line.slice(3);
      continue;
    }
    const match = /^[-*] \[([ xX])\] (.+)$/.exec(line);
    if (!match) throw new Error("Use # Board, ## Column and - [ ] Card or - [x] Card.");
    const done = match[1] !== " ";
    rows.push({
      board,
      column: column || (done ? "Done" : "To do"),
      title: match[2],
      done: String(done),
    });
  }
  return rows;
}

export function parsePortable(text: string, format: Format) {
  if (format === "json") return parseWorkspaceExport(JSON.parse(text));
  const csv =
    format === "csv"
      ? Papa.parse<Row>(text, {
          header: true,
          delimiter: ",",
          skipEmptyLines: "greedy",
          transformHeader: (name) => name.trim().toLowerCase(),
        })
      : null;
  if (csv?.errors.length) throw new Error("Check the CSV headings, quotes and row lengths.");
  const rows = csv?.data ?? markdownRows(text);
  const boards = new Map<string, WorkspaceExport["boards"][number]>();
  const now = new Date().toISOString();
  for (const row of rows) {
    if (!row.title?.trim()) throw new Error("Each row needs a title.");
    const name = row.board?.trim() || "Imported";
    if (!boards.has(name))
      boards.set(name, {
        id: generateBoardId(),
        name,
        columns: [],
        tasks: [],
        createdAt: now,
        updatedAt: now,
      });
    const board = boards.get(name)!;
    const done = row.done?.toLowerCase() === "true";
    const title = row.column?.trim() || (done ? "Done" : "To do");
    let column = board.columns.find((c) => c.title === title && c.countsAsDone === done);
    if (!column) {
      column = { id: generateColumnId(), title, countsAsDone: done };
      board.columns.push(column);
    }
    if (
      row.due &&
      (!/^\d{4}-\d{2}-\d{2}$/.test(row.due) ||
        !Number.isFinite(Date.parse(row.due)) ||
        new Date(row.due).toISOString().slice(0, 10) !== row.due)
    ) {
      throw new Error("Use a valid YYYY-MM-DD date in the due column.");
    }
    board.tasks.push({
      id: generateTaskId(),
      columnId: column.id,
      title: row.title.trim(),
      description: row.description || undefined,
      labels: (row.labels || "")
        .split(",")
        .map((l) => l.trim())
        .filter(Boolean),
      priority: (row.priority || "medium") as "low" | "medium" | "high",
      dueDate: row.due ? new Date(row.due).toISOString() : undefined,
      archivedAt: row.archived?.toLowerCase() === "true" ? now : undefined,
      createdAt: now,
      updatedAt: now,
      order: board.tasks.length,
    });
  }
  return parseWorkspaceExport({ app: "kanban", version: 1, boards: [...boards.values()] });
}
