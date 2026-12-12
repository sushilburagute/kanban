"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Archive, Copy, Palette, Redo2, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useWorkspaceStore } from "@/store/workspace";
import type { KanbanBoard, KanbanTask } from "@/types/kanban";

export function BoardTools({ board, archived }: { board: KanbanBoard; archived: KanbanTask[] }) {
  const [tool, setTool] = useState<"archive" | "appearance" | null>(null);
  const canUndo = useWorkspaceStore((state) => !!state.history[board.id]?.length);
  const canRedo = useWorkspaceStore((state) => !!state.future[board.id]?.length);
  const store = useWorkspaceStore.getState;
  return (
    <>
      <div className="flex items-center gap-0.5" role="group" aria-label="Board actions">
        <Button
          variant="ghost"
          size="icon"
          title="Undo"
          aria-label="Undo"
          disabled={!canUndo}
          onClick={() => store().undo(board.id)}
        >
          <Undo2 />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          title="Redo"
          aria-label="Redo"
          disabled={!canRedo}
          onClick={() => store().redo(board.id)}
        >
          <Redo2 />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          title="Archived cards"
          aria-label="Archived cards"
          onClick={() => setTool("archive")}
        >
          <Archive />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          title="Customize or duplicate board"
          aria-label="Customize or duplicate board"
          onClick={() => setTool("appearance")}
        >
          <Palette />
        </Button>
      </div>
      <Dialog
        open={!!tool}
        onOpenChange={(open) => {
          if (!open) setTool(null);
        }}
      >
        <DialogContent className="max-h-[90dvh] overflow-y-auto">
          {tool === "archive" ? (
            <>
              <DialogHeader>
                <DialogTitle>Archived cards</DialogTitle>
                <DialogDescription>
                  {archived.length
                    ? "Restore cards to their original column."
                    : "No archived cards on this board yet."}
                </DialogDescription>
              </DialogHeader>
              {archived.map((task) => (
                <div className="flex items-center gap-3 border-t pt-3" key={task.id}>
                  <div className="min-w-0 flex-1 break-words text-sm">
                    {task.title}
                    <p className="text-xs text-muted-foreground">
                      {board.columns.find((c) => c.id === task.columnId)?.title}
                    </p>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => store().archiveTask(board.id, task.id, false)}
                  >
                    Restore
                  </Button>
                </div>
              ))}
            </>
          ) : tool === "appearance" ? (
            <Appearance board={board} close={() => setTool(null)} />
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  );
}

function Appearance({ board, close }: { board: KanbanBoard; close: () => void }) {
  const [icon, setIcon] = useState(board.icon ?? "");
  const [accent, setAccent] = useState(board.accent ?? "");
  const [busy, setBusy] = useState(false);
  const router = useRouter();

  async function duplicate() {
    setBusy(true);
    try {
      const copy = await useWorkspaceStore.getState().duplicateBoard(board.id);
      close();
      router.push(`/boards/${copy.id}`);
    } catch {
      toast.error("Could not duplicate this board. Check your storage and retry.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>Customize board</DialogTitle>
        <DialogDescription>
          Choose a symbol and a tint. Setting a tint adds a contour map behind the board title.
        </DialogDescription>
      </DialogHeader>
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          useWorkspaceStore.getState().updateAppearance(board.id, {
            icon: icon.trim() || undefined,
            accent: accent || undefined,
          });
          close();
        }}
      >
        <div className="flex items-center gap-4">
          <label className="flex flex-1 items-center gap-2 text-sm">
            Icon
            <Input
              className="w-20"
              value={icon}
              maxLength={8}
              placeholder="🌲"
              onChange={(e) => setIcon(e.target.value)}
            />
          </label>
          <label className="flex items-center gap-2 text-sm">
            Tint
            <input
              className="h-10 w-14 rounded bg-transparent"
              type="color"
              value={accent || "#116448"}
              onChange={(e) => setAccent(e.target.value)}
            />
          </label>
        </div>
        <div className="flex justify-between gap-2">
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              setIcon("");
              setAccent("");
            }}
          >
            Reset
          </Button>
          <Button variant="brand" type="submit">
            Save appearance
          </Button>
        </div>
      </form>
      <div className="border-t pt-4">
        <Button variant="outline" disabled={busy} onClick={duplicate}>
          <Copy />
          Duplicate board
        </Button>
      </div>
    </>
  );
}
