"use client";

import Link from "next/link";
import { useState } from "react";
import { History, RotateCcw } from "lucide-react";
import { BoardPicker, Overview } from "@/components/overview/Agenda";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { useWorkspaceStore } from "@/store/workspace";

type Snapshot = ReturnType<typeof useWorkspaceStore.getState>["history"][string][number];

export default function HistoryPage() {
  const [selection, select] = useState("");
  const [preview, show] = useState<Snapshot | null>(null);
  const boards = useWorkspaceStore((state) => state.boards);
  const history = useWorkspaceStore((state) => state.history);
  const restore = useWorkspaceStore((state) => state.restoreHistory);
  const status = useWorkspaceStore((state) => state.saveStatus);
  const hydrated = useWorkspaceStore((state) => state.hydrated);
  const board = boards.find(({ id }) => id === selection);
  const entries = (board ? [board] : boards)
    .flatMap(({ id }) => history[id] ?? [])
    .sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());

  // Never apply a different snapshot if the bounded history changed while previewing.
  const index = preview ? (history[preview.board.id]?.indexOf(preview) ?? -1) : -1;
  return (
    <Overview
      title="History"
      description="Preview and restore earlier board states from this tab. History is limited and clears on reload. Export a backup in Settings to keep a copy."
      action={<BoardPicker boards={boards} value={board?.id ?? ""} onChange={select} />}
    >
      {!hydrated ? (
        <p role="status">Loading history…</p>
      ) : !entries.length ? (
        <div className="space-y-3 rounded-xl border bg-card p-8 text-center">
          <History className="mx-auto size-8 text-brand" aria-hidden />
          <h2 className="text-lg font-semibold">No changes to review yet</h2>
          <p className="text-sm text-muted-foreground">
            Edit a board or card to start its history.
          </p>
          <Button asChild variant="outline">
            <Link href={board ? "/boards/" + board.id : "/boards"}>Open board</Link>
          </Button>
        </div>
      ) : (
        <ol className="divide-y rounded-xl border bg-card">
          {entries.map((snapshot, i) => (
            <li key={i} className="flex flex-wrap items-center gap-3 px-4 py-4">
              <div className="min-w-0 flex-1">
                <h2 className="truncate font-semibold">{snapshot.board.name}</h2>
                <p className="text-sm text-muted-foreground break-words">
                  Before &ldquo;{snapshot.label}&rdquo; · {snapshot.tasks.length} cards
                </p>
                <time className="text-xs text-muted-foreground">
                  {new Date(snapshot.at).toLocaleString()}
                </time>
              </div>
              <Button variant="outline" onClick={() => show(snapshot)}>
                Preview
              </Button>
            </li>
          ))}
        </ol>
      )}
      <Dialog
        open={!!preview}
        onOpenChange={(open) => {
          if (!open) show(null);
        }}
      >
        {preview && (
          <DialogContent className="sm:max-w-2xl">
            <DialogTitle className="pr-6 break-words">{preview.board.name}</DialogTitle>
            <DialogDescription>
              Restoring replaces this board’s current name, columns and cards, including archived
              cards.
            </DialogDescription>
            <div className="max-h-[45dvh] space-y-4 overflow-y-auto">
              {preview.board.columns.map((column) => (
                <section key={column.id}>
                  <h3 className="font-semibold break-words">{column.title}</h3>
                  <ul className="mt-2 divide-y rounded-lg bg-muted text-sm">
                    {preview.tasks
                      .filter((task) => task.columnId === column.id)
                      .sort((a, b) => a.order - b.order)
                      .map((task) => (
                        <li className="break-words px-3 py-2" key={task.id}>
                          {task.title}
                          {task.archivedAt && " (archived)"}
                        </li>
                      ))}
                  </ul>
                </section>
              ))}
            </div>
            {index === -1 && <p role="alert">This version is no longer available.</p>}
            <DialogFooter>
              <Button variant="outline" onClick={() => show(null)}>
                Cancel
              </Button>
              <Button
                variant="brand"
                disabled={index === -1 || status !== "saved"}
                onClick={() => {
                  restore(preview.board.id, index);
                  show(null);
                }}
              >
                <RotateCcw /> Restore this version
              </Button>
            </DialogFooter>
          </DialogContent>
        )}
      </Dialog>
    </Overview>
  );
}
