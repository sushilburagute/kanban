"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { CheckCheck, Keyboard, LoaderCircle, Search } from "lucide-react";
import { SidebarTrigger, useSidebar } from "@/components/ui/sidebar";
import { useWorkspaceStore } from "@/store/workspace";

const Commands = dynamic(() => import("@/components/overview/Commands"));

export function WorkspaceToolbar() {
  const [panel, setPanel] = useState<"search" | "help" | null>(null);
  const { open, isMobile, openMobile } = useSidebar();
  const status = useWorkspaceStore((state) => state.saveStatus);
  const hydrated = useWorkspaceStore((state) => state.hydrated);
  const retrySave = useWorkspaceStore((state) => state.retrySave);

  useEffect(() => {
    function handleShortcuts(event: KeyboardEvent) {
      if (
        event.defaultPrevented ||
        event.altKey ||
        event.isComposing ||
        document.querySelector('[role="dialog"]')
      )
        return;
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setPanel("search");
      } else if (
        event.key === "?" &&
        !(event.target as HTMLElement)?.closest?.("input, textarea, select, [contenteditable]")
      ) {
        event.preventDefault();
        setPanel("help");
      }
    }
    window.addEventListener("keydown", handleShortcuts);
    return () => window.removeEventListener("keydown", handleShortcuts);
  }, []);

  return (
    <>
      <div className="sticky top-0 z-30 flex h-14 shrink-0 items-center gap-2 border-b bg-background px-3 sm:px-5">
        <SidebarTrigger
          className="size-9 rounded-md border-0 shadow-none"
          aria-expanded={isMobile ? openMobile : open}
        />
        <button
          aria-keyshortcuts="Control+k Meta+k"
          onClick={() => setPanel("search")}
          className="flex h-9 min-w-0 max-w-sm flex-1 items-center gap-2 rounded-lg border bg-card px-3 text-left text-sm text-muted-foreground hover:border-brand focus-visible:ring-2"
        >
          <Search className="size-4 shrink-0" />
          <span className="truncate">
            Search<span className="max-sm:sr-only"> workspace</span>
          </span>
          <span
            aria-hidden
            className="ml-auto hidden shrink-0 font-mono text-xs before:content-[attr(data-keys)] sm:inline"
            data-keys="⌘ / Ctrl K"
          />
        </button>
        <div
          role="status"
          className="ml-auto flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground"
        >
          {hydrated && status === "saving" && (
            <>
              <LoaderCircle className="size-4 motion-safe:animate-spin" />
              Saving
            </>
          )}
          {hydrated && status === "saved" && (
            <>
              <CheckCheck className="size-4 text-brand" />
              Saved<span className="hidden lg:inline">locally</span>
            </>
          )}
        </div>
        <button
          className="grid size-9 shrink-0 place-items-center rounded-md hover:bg-accent focus-visible:ring-2"
          onClick={() => setPanel("help")}
          aria-label="Keyboard shortcuts"
          title="Keyboard shortcuts (?)"
        >
          <Keyboard size={18} />
        </button>
      </div>
      {status === "error" && (
        <div
          role="alert"
          className="flex items-center justify-center gap-3 bg-destructive/10 px-4 py-2 text-sm text-destructive"
        >
          Changes could not be saved.
          <button className="font-semibold underline" onClick={() => void retrySave()}>
            Retry
          </button>
        </div>
      )}
      {panel && <Commands panel={panel} close={() => setPanel(null)} />}
    </>
  );
}
