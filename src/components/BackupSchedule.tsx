"use client";

import { useEffect } from "react";
import { toast } from "sonner";
import { useWorkspaceStore } from "@/store/workspace";
import { exportWorkspace } from "@/lib/storage";
import { backupKey, reminderKey, scheduleKey, recoveryDates, remember } from "@/lib/recovery";

export function BackupSchedule() {
  const ready = useWorkspaceStore((s) => s.hydrated && s.boards.length > 0);
  useEffect(() => {
    if (!ready) return;
    let stopped = false;
    async function check() {
      try {
        if (
          localStorage.getItem(reminderKey) &&
          Date.now() - Number(localStorage.getItem(backupKey)) > 7 * 86400000
        ) {
          toast("Keep a copy outside this browser", {
            id: "backup",
            description: "Download a JSON backup in Settings.",
          });
        }
        if (!localStorage.getItem(scheduleKey)) return;
        const today = new Date().toISOString().slice(0, 10);
        if ((await recoveryDates()).includes(today)) return;
        await useWorkspaceStore.getState().flush();
        const data = await exportWorkspace();
        if (!stopped && localStorage.getItem(scheduleKey)) await remember(data);
      } catch {
        if (!stopped) toast.error("Check recovery storage in Settings.");
      }
    }
    void check();
    const timer = setInterval(check, 3600000);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [ready]);
  return null;
}
