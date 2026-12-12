"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Download, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useWorkspaceStore } from "@/store/workspace";
import { exportWorkspace, parseWorkspaceExport, type ParsedImport } from "@/lib/storage";
import { parsePortable, serialize, type Format } from "@/lib/portable";
import { canLinkFile, linkFile, pushFile, type LinkedFile } from "@/lib/file-sync";
import {
  backupKey,
  reminderKey,
  scheduleKey,
  recoveryDates,
  readRecovery,
  remember,
  clearRecovery,
  clearViews,
} from "@/lib/recovery";
import { metricsEnabled, readMetrics, setMetrics } from "@/lib/analytics";

type Pending = { data: ParsedImport; revision: number; append: boolean; linked?: LinkedFile };

async function snapshot() {
  await useWorkspaceStore.getState().flush();
  return exportWorkspace();
}

export function DataControls() {
  const file = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const count = useWorkspaceStore((s) => s.boards.length);
  const [pending, setPending] = useState<Pending>();
  const [format, setFormat] = useState<Format>("json");
  const [busy, setBusy] = useState(false);
  const [dates, setDates] = useState<string[]>([]);
  const [linked, setLinked] = useState<LinkedFile>();
  const [preferences, setPreferences] = useState({
    daily: false,
    remind: false,
    metrics: false,
    link: false,
  });
  const [counts, setCounts] = useState<Record<string, number>>({});
  useEffect(() => {
    async function load() {
      try {
        setPreferences({
          daily: !!localStorage.getItem(scheduleKey),
          remind: !!localStorage.getItem(reminderKey),
          metrics: metricsEnabled(),
          link: canLinkFile(),
        });
        setCounts(readMetrics());
        setDates(await recoveryDates());
      } catch {
        toast.error("Could not load recovery options.");
      }
    }
    void load();
  }, []);

  async function run(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    try {
      await action();
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return;
      toast.error(
        error instanceof SyntaxError
          ? "Choose a valid Kanban file."
          : error instanceof Error
            ? error.message
            : "Could not complete this operation."
      );
    } finally {
      setBusy(false);
    }
  }

  async function download() {
    const data = await snapshot();
    const text = serialize(data, format);
    const url = URL.createObjectURL(
      new Blob([text], {
        type: { json: "application/json", csv: "text/csv", md: "text/markdown" }[format],
      })
    );
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "kanban-backup-" + data.exportedAt.slice(0, 10) + "." + format;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    if (format === "json") {
      try {
        localStorage.setItem(backupKey, String(Date.now()));
      } catch {
        toast.warning("Download started. Could not save the reminder date.");
      }
    }
  }

  async function review(data: ParsedImport, append = false, linked?: LinkedFile) {
    const store = useWorkspaceStore.getState;
    await store().flush();
    const revision = store().revision;
    if (append && store().boards.length) {
      const current = parseWorkspaceExport(await exportWorkspace());
      data = {
        boards: [...current.boards, ...data.boards],
        tasksByBoard: { ...current.tasksByBoard, ...data.tasksByBoard },
      };
    }
    setPending({ data, append, revision, linked });
  }

  async function confirm() {
    if (!pending) return;
    const destination = pending.data.boards[pending.append ? count : 0];
    await useWorkspaceStore.getState().applyImport(pending.data, pending.revision);
    setPending(undefined);
    if (!pending.append) {
      try {
        clearViews();
      } catch {
        toast.warning("Could not clear saved views.");
      }
    }
    toast.success("Workspace updated");
    if (pending.linked) setLinked(pending.linked);
    else router.push("/boards/" + destination.id);
  }

  async function toggle(key: "daily" | "remind" | "metrics") {
    const value = !preferences[key];
    if (key === "metrics") {
      setMetrics(value);
      setCounts({});
    } else {
      const name = key === "daily" ? scheduleKey : reminderKey;
      if (value) {
        if (key === "daily") {
          await remember(await snapshot());
          setDates(await recoveryDates());
        }
        localStorage.setItem(name, "yes");
      } else localStorage.removeItem(name);
    }
    setPreferences({ ...preferences, [key]: value });
  }

  return (
    <div className="space-y-6 text-sm">
      <div className="flex flex-wrap gap-2">
        <select
          aria-label="Export format"
          className="rounded-md border bg-card px-3 py-2"
          value={format}
          onChange={(e) => setFormat(e.target.value as Format)}
        >
          <option value="json">JSON backup</option>
          <option value="csv">CSV table</option>
          <option value="md">Markdown list</option>
        </select>
        <Button variant="outline" disabled={busy || !count} onClick={() => run(download)}>
          <Download />
          Export backup
        </Button>
        <input
          hidden
          type="file"
          ref={file}
          accept=".json,.csv,.md,.markdown"
          onChange={(e) => {
            const selection = e.target.files?.[0];
            e.target.value = "";
            if (!selection) return;
            void run(async () => {
              const type = /\.csv$/i.test(selection.name)
                ? "csv"
                : /\.md$|\.markdown$/i.test(selection.name)
                  ? "md"
                  : "json";
              await review(parsePortable(await selection.text(), type), type !== "json");
            });
          }}
        />
        <Button disabled={busy} variant="outline" onClick={() => file.current?.click()}>
          <Upload />
          Import backup
        </Button>
      </div>
      <p className="text-muted-foreground">
        JSON restores the entire workspace. CSV tables and Markdown checklists add new boards and
        omit advanced fields. Only JSON preserves subtasks and history of column changes.
      </p>
      <fieldset disabled={busy} className="space-y-3 border-t pt-5">
        <legend className="pr-3 font-semibold">Recovery</legend>
        {(
          [
            ["remind", "Remind me when my last JSON download is over a week old"],
            ["daily", "Keep the last seven daily snapshots in this browser"],
          ] as const
        ).map(([key, label]) => (
          <label className="flex items-center gap-3" key={key}>
            <input
              className="size-4 shrink-0 accent-brand"
              type="checkbox"
              checked={preferences[key]}
              onChange={() => run(() => toggle(key))}
            />
            {label}
          </label>
        ))}
        <p className="text-muted-foreground">
          Snapshots run while the workspace is open. Clearing browser data removes them too. Turning
          snapshots off keeps existing copies.
        </p>
        {dates.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {dates.map((date) => (
              <Button
                key={date}
                size="sm"
                variant="outline"
                onClick={() =>
                  run(async () => review(parseWorkspaceExport(await readRecovery(date))))
                }
              >
                Restore {date}
              </Button>
            ))}
            {!preferences.daily && (
              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  run(async () => {
                    if (window.confirm("Permanently remove all recovery snapshots?")) {
                      await clearRecovery();
                      setDates([]);
                    }
                  })
                }
              >
                Delete snapshots
              </Button>
            )}
          </div>
        )}
      </fieldset>
      {preferences.link && (
        <fieldset disabled={busy} className="space-y-3 border-t pt-5">
          <legend className="pr-3 font-semibold">Sync through a file</legend>
          <p className="text-muted-foreground">
            Choose a private shared folder. Save on one device, wait for the folder to sync, then
            load on the other. Changes never merge automatically. The connection ends when you leave
            Settings.
          </p>
          <div className="flex flex-wrap gap-2">
            {!linked ? (
              <>
                <Button
                  disabled={!count}
                  variant="outline"
                  onClick={() =>
                    run(async () => {
                      const target = await linkFile(true);
                      setLinked(await pushFile(target, await snapshot()));
                      toast.success("Saved a new sync file");
                    })
                  }
                >
                  Create file
                </Button>
                <Button
                  variant="outline"
                  onClick={() =>
                    run(async () => {
                      const target = await linkFile(false);
                      await review(parseWorkspaceExport(JSON.parse(target.text)), false, target);
                    })
                  }
                >
                  Load existing file
                </Button>
              </>
            ) : (
              <>
                <span className="w-full break-all">{linked.handle.name}</span>
                <Button
                  disabled={!count}
                  variant="outline"
                  onClick={() =>
                    run(async () => {
                      setLinked(await pushFile(linked, await snapshot()));
                      toast.success("Saved to file");
                    })
                  }
                >
                  Save to file
                </Button>
                <Button
                  variant="outline"
                  onClick={() =>
                    run(async () => {
                      const text = await (await linked.handle.getFile()).text();
                      await review(parseWorkspaceExport(JSON.parse(text)), false, {
                        ...linked,
                        text,
                      });
                    })
                  }
                >
                  Load from file
                </Button>
                <Button variant="ghost" onClick={() => setLinked(undefined)}>
                  Disconnect
                </Button>
              </>
            )}
          </div>
        </fieldset>
      )}
      <fieldset disabled={busy} className="space-y-3 border-t pt-5">
        <legend className="pr-3 font-semibold">Privacy</legend>
        <label className="flex items-center gap-3">
          <input
            className="size-4 shrink-0 accent-brand"
            type="checkbox"
            checked={preferences.metrics}
            onChange={() => run(() => toggle("metrics"))}
          />
          Count actions locally on this device
        </label>
        <p className="text-muted-foreground">
          Only totals are stored. No analytics leave this browser. Turning this off clears the
          counts.
        </p>
        {preferences.metrics &&
          Object.entries(counts).map(([name, total]) => (
            <p key={name}>
              {name.replaceAll("_", " ")} · {total}
            </p>
          ))}
      </fieldset>
      <Dialog
        open={!!pending}
        onOpenChange={(open) => {
          if (!busy && !open) setPending(undefined);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {pending?.append ? "Add imported boards?" : "Replace workspace with backup?"}
            </DialogTitle>
            <DialogDescription>
              {pending?.append
                ? "Existing boards will be kept."
                : "All current boards and cards will be replaced. Export a backup first if needed."}{" "}
              The resulting workspace will have {pending?.data.boards.length} boards and{" "}
              {Object.values(pending?.data.tasksByBoard ?? {}).flat().length} cards.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" disabled={busy} onClick={() => setPending(undefined)}>
              Cancel
            </Button>
            <Button variant="brand" disabled={busy} onClick={() => run(confirm)}>
              {pending?.append ? "Add boards" : "Import and replace"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
