"use client";

import { useState } from "react";
import { Bookmark, Trash2 } from "lucide-react";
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
import { isFilterActive, parseSavedViews, type BoardFilter, type SavedView } from "@/lib/filters";

export function SavedViews({
  boardId,
  filter,
  onChange,
}: {
  boardId: string;
  filter: BoardFilter;
  onChange: (filter: BoardFilter) => void;
}) {
  const [views, setViews] = useState<SavedView[]>([]);
  const [name, setName] = useState("");
  const [open, setOpen] = useState(false);
  const key = "kanban.views." + boardId;

  function show() {
    try {
      setViews(parseSavedViews(localStorage.getItem(key)));
      setName("");
      setOpen(true);
    } catch {
      toast.error("Enable local storage to use saved views.");
    }
  }
  function persist(next: SavedView[]) {
    try {
      localStorage.setItem(key, JSON.stringify(next));
      setViews(next);
      setName("");
    } catch {
      toast.error("Could not save views. Check browser storage.");
    }
  }
  return (
    <>
      <Button size="sm" variant="ghost" onClick={show}>
        <Bookmark />
        Views
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Saved views</DialogTitle>
            <DialogDescription>
              Save a combination of search and filters for this board. Relative dates update
              automatically. Views stay in this browser.
            </DialogDescription>
          </DialogHeader>
          {isFilterActive(filter) ? (
            <form
              className="flex gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                const title = name.trim();
                if (title)
                  persist([
                    { name: title, filter },
                    ...views.filter((view) => view.name !== title),
                  ]);
              }}
            >
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                aria-label="View name"
                placeholder="View name"
                maxLength={60}
              />
              <Button variant="brand" type="submit" disabled={!name.trim()}>
                {views.some((view) => view.name === name.trim()) ? "Replace" : "Save"}
              </Button>
            </form>
          ) : (
            <p className="text-sm">Apply a filter or search to save a new view.</p>
          )}
          {views.map((view) => (
            <div className="flex items-center gap-2 border-t pt-2" key={view.name}>
              <button
                className="min-w-0 flex-1 break-words py-2 text-left text-sm font-medium hover:underline"
                onClick={() => {
                  onChange(view.filter);
                  setOpen(false);
                }}
              >
                {view.name}
              </button>
              <Button
                variant="ghost"
                size="icon"
                aria-label={`Remove ${view.name}`}
                onClick={() => persist(views.filter((item) => item !== view))}
              >
                <Trash2 />
              </Button>
            </div>
          ))}
        </DialogContent>
      </Dialog>
    </>
  );
}
