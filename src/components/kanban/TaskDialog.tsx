"use client";

import { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { Archive, Plus, Timer, Trash2, X } from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { PRIORITY_LABEL, PRIORITY_ORDER_ASC } from "@/lib/priority";
import { generateTaskId } from "@/lib/kanban";
import type { BoardColumn, KanbanTask, TaskPriority } from "@/types/kanban";
import { FocusTimer } from "./FocusTimer";

const Markdown = dynamic(() => import("react-markdown"), {
  loading: () => <p>Preparing preview…</p>,
});

export type TaskDialogFormValues = {
  title: string;
  description: string;
  columnId: string;
  priority: TaskPriority;
  dueDate: string;
  labels: string;
  subtasks: NonNullable<KanbanTask["subtasks"]>;
  recurrence?: KanbanTask["recurrence"];
};

type TaskDialogProps = {
  mode: "create" | "edit";
  columns: BoardColumn[];
  initialValues: TaskDialogFormValues;
  onClose: () => void;
  onSubmit: (values: TaskDialogFormValues) => void;
  onDelete?: () => void;
  onArchive?: () => void;
};

const selectStyle = "h-10 w-full min-w-0 rounded-md border border-input bg-card px-2 text-sm";

export function TaskDialog({
  mode,
  columns,
  initialValues,
  onClose,
  onSubmit,
  onDelete,
  onArchive,
}: TaskDialogProps) {
  const [values, setValues] = useState(initialValues);
  const [preview, setPreview] = useState(false);
  const [focus, setFocus] = useState(false);
  const [discard, setDiscard] = useState(false);
  const [draft, setDraft] = useState("");
  const [original] = useState(initialValues);
  const originalText = useMemo(() => JSON.stringify(original), [original]);
  const changed = useMemo(
    () => originalText !== JSON.stringify(initialValues),
    [initialValues, originalText]
  );
  const dirty = originalText !== JSON.stringify(values) || !!draft.trim();
  const patch = (changes: Partial<TaskDialogFormValues>) =>
    setValues((current) => ({ ...current, ...changes }));
  function close() {
    if (dirty) setDiscard(true);
    else onClose();
  }
  function withDraft() {
    const title = draft.trim();
    return title
      ? [...values.subtasks, { id: generateTaskId(), title, done: false }]
      : values.subtasks;
  }
  function addStep() {
    if (!draft.trim()) return;
    patch({ subtasks: withDraft() });
    setDraft("");
  }
  const valid = !!values.title.trim() && columns.some((c) => c.id === values.columnId) && !changed;

  return (
    <Sheet
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <SheetContent
        onOpenAutoFocus={(event) => {
          const field = document.getElementById("task-title");
          if (field && mode === "create") {
            event.preventDefault();
            field.focus();
          }
        }}
        className="flex w-full flex-col gap-0 overflow-y-auto p-0 motion-reduce:animate-none sm:max-w-lg"
      >
        <SheetHeader className="border-b p-5 pr-10 text-left">
          <SheetTitle>{mode === "create" ? "Add card" : focus ? "Focus" : "Edit card"}</SheetTitle>
          <SheetDescription className="sr-only">
            Manage the card, deadline and checklist.
          </SheetDescription>
        </SheetHeader>
        {discard && (
          <div
            className="sticky top-0 z-10 flex flex-wrap items-center gap-2 border-b bg-card p-3 text-sm"
            role="alert"
          >
            <span className="mr-auto">Discard edits?</span>
            <Button size="sm" variant="outline" onClick={() => setDiscard(false)}>
              Keep editing
            </Button>
            <Button size="sm" variant="destructive" onClick={onClose}>
              Discard
            </Button>
          </div>
        )}
        {focus ? (
          <FocusTimer title={values.title} onExit={() => setFocus(false)} />
        ) : (
          <>
            <form
              className="flex-1 space-y-5 p-5"
              id="task-dialog-form"
              onSubmit={(event) => {
                event.preventDefault();
                if (valid) onSubmit({ ...values, subtasks: withDraft() });
              }}
            >
              {changed && (
                <p role="alert" className="text-sm text-destructive">
                  This card changed in another window. Copy your edits and reopen the card to review
                  the latest version.
                </p>
              )}
              <div className="space-y-2">
                <Label htmlFor="task-title">Title</Label>
                <Input
                  id="task-title"
                  required
                  value={values.title}
                  placeholder="What needs doing?"
                  onChange={(event) => patch({ title: event.target.value })}
                />
              </div>
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label htmlFor="task-description">Description</Label>
                  <button
                    type="button"
                    className="text-xs font-medium text-brand hover:underline"
                    aria-pressed={preview}
                    onClick={() => setPreview(!preview)}
                  >
                    {preview ? "Write" : "Preview Markdown"}
                  </button>
                </div>
                <Textarea
                  id="task-description"
                  className={preview ? "hidden" : ""}
                  hidden={preview}
                  rows={3}
                  placeholder="Notes, links or next steps…"
                  value={values.description}
                  onChange={(event) => patch({ description: event.target.value })}
                />
                {preview && (
                  <div className="max-h-72 min-h-20 space-y-2 overflow-auto rounded-md border bg-card p-3 text-sm [overflow-wrap:anywhere] [&_a]:text-brand [&_a]:underline [&_h1]:text-xl [&_h2]:text-lg [&_ol]:list-decimal [&_ol]:pl-5 [&_ul]:list-disc [&_ul]:pl-5">
                    <Markdown skipHtml disallowedElements={["img"]}>
                      {values.description || "Nothing to preview yet."}
                    </Markdown>
                  </div>
                )}
              </div>
              <fieldset className="space-y-2">
                <legend className="text-sm font-medium">
                  Checklist · {values.subtasks.filter((item) => item.done).length}/
                  {values.subtasks.length}
                </legend>
                {values.subtasks.map((step, i) => (
                  <div key={step.id} className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      className="size-4 shrink-0 accent-brand"
                      checked={step.done}
                      aria-label={`Complete ${step.title}`}
                      onChange={() =>
                        patch({
                          subtasks: values.subtasks.map((item) =>
                            item === step ? { ...item, done: !item.done } : item
                          ),
                        })
                      }
                    />
                    <span
                      className={`min-w-0 flex-1 break-words text-sm ${step.done ? "text-muted-foreground line-through" : ""}`}
                    >
                      {step.title}
                    </span>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      aria-label={`Remove step ${i + 1}`}
                      onClick={() =>
                        patch({ subtasks: values.subtasks.filter((item) => item !== step) })
                      }
                    >
                      <X />
                    </Button>
                  </div>
                ))}
                <div className="flex gap-2">
                  <Input
                    aria-label="New subtask"
                    placeholder="Add a step"
                    value={draft}
                    onChange={(event) => setDraft(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" && !event.nativeEvent.isComposing) {
                        event.preventDefault();
                        addStep();
                      }
                    }}
                  />
                  <Button
                    type="button"
                    size="icon"
                    variant="outline"
                    className="shrink-0"
                    aria-label="Add subtask"
                    disabled={!draft.trim()}
                    onClick={addStep}
                  >
                    <Plus />
                  </Button>
                </div>
              </fieldset>
              <div className="grid grid-cols-2 gap-4">
                <div className="min-w-0 space-y-2">
                  <Label htmlFor="task-column">Column</Label>
                  <select
                    id="task-column"
                    className={selectStyle}
                    value={values.columnId}
                    onChange={(event) => patch({ columnId: event.target.value })}
                  >
                    {columns.map((column) => (
                      <option key={column.id} value={column.id}>
                        {column.title}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="min-w-0 space-y-2">
                  <Label htmlFor="task-priority">Priority</Label>
                  <select
                    id="task-priority"
                    className={selectStyle}
                    value={values.priority}
                    onChange={(event) => patch({ priority: event.target.value as TaskPriority })}
                  >
                    {PRIORITY_ORDER_ASC.map((priority) => (
                      <option key={priority} value={priority}>
                        {PRIORITY_LABEL[priority]}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="col-span-2 min-w-0 space-y-2 sm:col-span-1">
                  <Label htmlFor="task-due-date">Due date</Label>
                  <Input
                    type="date"
                    id="task-due-date"
                    className="h-10"
                    required={!!values.recurrence}
                    value={values.dueDate}
                    onChange={(event) => patch({ dueDate: event.target.value })}
                  />
                </div>
                <div className="col-span-2 min-w-0 space-y-2 sm:col-span-1">
                  <Label htmlFor="task-repeat">Repeat on completion</Label>
                  <select
                    id="task-repeat"
                    className={selectStyle}
                    value={values.recurrence ?? ""}
                    onChange={(event) =>
                      patch({
                        recurrence: (event.target.value || undefined) as KanbanTask["recurrence"],
                      })
                    }
                  >
                    <option value="">Never</option>
                    <option value="daily">Daily</option>
                    <option value="weekly">Weekly</option>
                    <option value="monthly">Monthly</option>
                  </select>
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="task-labels">Labels</Label>
                <Input
                  id="task-labels"
                  placeholder="Design, Research"
                  value={values.labels}
                  onChange={(event) => patch({ labels: event.target.value })}
                />
                <p className="text-xs text-muted-foreground">
                  Separate multiple labels with commas.
                </p>
              </div>
              {mode === "edit" && (
                <div className="flex flex-wrap gap-1 border-t pt-3">
                  <Button type="button" size="sm" variant="ghost" onClick={() => setFocus(true)}>
                    <Timer />
                    Focus
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={changed || dirty}
                    onClick={onArchive}
                  >
                    <Archive />
                    Archive
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={changed || dirty}
                    className="text-destructive"
                    onClick={onDelete}
                  >
                    <Trash2 />
                    Delete card
                  </Button>
                </div>
              )}
            </form>
            <div className="sticky bottom-0 flex justify-end gap-2 border-t bg-background p-4">
              <Button variant="outline" onClick={close}>
                Cancel
              </Button>
              <Button type="submit" form="task-dialog-form" variant="brand" disabled={!valid}>
                {mode === "create" ? "Add card" : "Save changes"}
              </Button>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
