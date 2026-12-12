"use client";

import { useRouter, usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { CreateBoardDialog } from "@/components/boards/BoardDialogs";
import { useOverview } from "@/hooks/use-overview";
import { cardHref } from "@/lib/workspace-overview";
import { cn } from "@/lib/utils";

const shortcuts = [
  ["Search workspace", "Ctrl / ⌘ K"],
  ["Toggle sidebar", "Ctrl / ⌘ B"],
  ["Keyboard shortcuts", "?"],
  ["Close a dialog", "Esc"],
  ["Find cards on a board", "/"],
  ["New card on a board", "N"],
  ["Edit focused card", "E"],
  ["Undo a board change", "Ctrl / ⌘ Z"],
  ["Redo a board change", "Ctrl / ⌘ Shift Z"],
];

export default function Commands({
  panel,
  close,
}: {
  panel: "search" | "help";
  close: () => void;
}) {
  const [creating, setCreating] = useState(false);
  if (creating)
    return (
      <CreateBoardDialog
        open
        onOpenChange={(open) => {
          if (!open) close();
        }}
      />
    );

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <DialogContent className="min-w-0 gap-4 p-5 sm:max-w-xl">
        <DialogTitle>{panel === "help" ? "Keyboard shortcuts" : "Search workspace"}</DialogTitle>
        <DialogDescription className="sr-only">
          {panel === "help"
            ? "Available keyboard commands"
            : "Use the arrow keys and Enter to select a result."}
        </DialogDescription>
        {panel === "help" ? (
          <dl className="divide-y">
            {shortcuts.map(([label, keys]) => (
              <div className="flex items-center justify-between gap-3 py-2.5 text-sm" key={label}>
                <dt>{label}</dt>
                <dd>
                  <kbd className="whitespace-nowrap rounded-md bg-muted p-1.5 text-xs">{keys}</kbd>
                </dd>
              </div>
            ))}
          </dl>
        ) : (
          <SearchPanel close={close} create={() => setCreating(true)} />
        )}
      </DialogContent>
    </Dialog>
  );
}

type Entry = { label: string; group: string; run: () => void };

function SearchPanel({ close, create }: { close: () => void; create: () => void }) {
  const { boards, rows, ready } = useOverview();
  const router = useRouter();
  const path = usePathname();
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);
  const list = useRef<HTMLDivElement>(null);
  const needle = query.trim().toLowerCase();
  const matches = (value: string) => !needle || value.toLowerCase().includes(needle);
  const results: Entry[] = [];
  function link(group: string, label: string, href: string) {
    results.push({
      group,
      label,
      run: () => {
        close();
        router.push(href);
      },
    });
  }
  if (matches("New board create"))
    results.push({ group: "Action", label: "New board", run: create });
  const current = boards.find((board) => path === `/boards/${board.id}`);
  if (current && matches("Add card new create")) link(current.name, "Add card", path + "?new=1");
  for (const title of ["Today", "Calendar", "Stats", "History", "Settings"]) {
    if (matches(title)) link("Open", title, "/" + title.toLowerCase());
  }
  for (const board of boards) {
    const url = "/boards/" + encodeURIComponent(board.id);
    if (matches(board.name)) link("Board", board.name, url);
    if (board !== current && matches("Add card new create " + board.name))
      link("Action", "Add card to " + board.name, url + "?new=1");
  }
  for (const { task, board } of rows) {
    if (results.length > 50) break;
    if (
      matches(
        [
          task.title,
          task.description,
          ...task.labels,
          ...(task.subtasks?.map((s) => s.title) ?? []),
        ].join(" ")
      )
    ) {
      link(board.name, task.title, cardHref(board.id, task.id));
    }
  }
  const limit = Math.min(50, results.length);
  const selected = Math.min(index, limit - 1);
  useEffect(() => {
    list.current?.children[selected]?.scrollIntoView({ block: "nearest" });
  }, [selected, query]);

  return (
    <>
      <input
        type="text"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded
        aria-controls="command-results"
        aria-activedescendant={selected >= 0 ? "result-" + selected : undefined}
        aria-label="Find a card, board or action"
        autoFocus
        value={query}
        placeholder="Find a card, board or action"
        onChange={(event) => {
          setIndex(0);
          setQuery(event.target.value);
        }}
        onKeyDown={(event) => {
          if (!results.length || event.nativeEvent.isComposing) return;
          if (event.key === "Enter") {
            event.preventDefault();
            results[selected].run();
          } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            setIndex((selected + (event.key === "ArrowDown" ? 1 : -1) + limit) % limit);
          }
        }}
        className="h-11 w-full min-w-0 rounded-lg border border-input bg-background px-3 text-base focus-visible:ring-2"
      />
      <div
        ref={list}
        role="listbox"
        id="command-results"
        aria-label="Results"
        className="max-h-[48dvh] min-w-0 overflow-y-auto"
      >
        {results.slice(0, limit).map((result, i) => (
          <div
            role="option"
            id={"result-" + i}
            key={i}
            aria-selected={selected === i}
            onClick={result.run}
            className={cn(
              "flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-md px-3 py-2 text-sm hover:bg-muted",
              selected === i && "bg-accent font-medium"
            )}
          >
            <span className="truncate">{result.label}</span>
            <span className="max-w-[40%] shrink-0 truncate text-xs text-muted-foreground">
              {result.group}
            </span>
          </div>
        ))}
      </div>
      <p role="status" className="text-xs text-muted-foreground">
        {!ready
          ? "Loading cards…"
          : !results.length
            ? "No matches. Try another title or label."
            : results.length > 50
              ? "Showing the first 50 matches. Type more to narrow your search."
              : "↑ ↓ to select · Enter to open"}
      </p>
    </>
  );
}
