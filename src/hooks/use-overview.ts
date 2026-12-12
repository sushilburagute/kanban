"use client";

import { useEffect, useMemo, useState } from "react";
import { useWorkspaceStore } from "@/store/workspace";
import { localDateKey } from "@/lib/filters";
import { cardRows } from "@/lib/workspace-overview";

export function useAllBoards() {
  const boards = useWorkspaceStore((state) => state.boards);
  const tasks = useWorkspaceStore((state) => state.tasksByBoard);
  const hydrated = useWorkspaceStore((state) => state.hydrated);
  const loadAllTasks = useWorkspaceStore((state) => state.loadAllTasks);

  useEffect(() => {
    if (hydrated) void loadAllTasks();
  }, [hydrated, boards, loadAllTasks]);

  const ready = hydrated && boards.every((b) => tasks[b.id] !== undefined);
  return { boards, tasks, ready };
}

export function useOverview() {
  const { boards, tasks, ready } = useAllBoards();
  const rows = useMemo(() => cardRows(boards, tasks), [boards, tasks]);
  return { boards, rows, ready };
}

export function useToday() {
  const [today, setToday] = useState(() => localDateKey(new Date()));
  useEffect(() => {
    let timer: number;
    function refresh() {
      window.clearTimeout(timer);
      const now = new Date();
      setToday(localDateKey(now));
      const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
      timer = window.setTimeout(refresh, midnight.getTime() - now.getTime() + 100);
    }
    refresh();
    window.addEventListener("focus", refresh);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("focus", refresh);
    };
  }, []);
  return today;
}
