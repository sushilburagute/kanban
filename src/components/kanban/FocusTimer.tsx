"use client";

import { useEffect, useState } from "react";
import { ArrowLeft, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";

const duration = 25 * 60;

export function FocusTimer({ title, onExit }: { title: string; onExit: () => void }) {
  const [seconds, setSeconds] = useState(duration);
  const [end, setEnd] = useState<number | null>(null);

  useEffect(() => {
    if (!end) return;
    const deadline = end;
    function sync() {
      const remaining = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setSeconds(remaining);
      if (!remaining) setEnd(null);
    }
    const interval = window.setInterval(sync, 1000);
    document.addEventListener("visibilitychange", sync);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", sync);
    };
  }, [end]);

  return (
    <div className="flex min-h-80 flex-1 flex-col items-center justify-center gap-6 text-center">
      <h3 className="max-w-full break-words text-2xl font-bold">{title}</h3>
      <div role="timer" className="font-mono text-6xl tracking-tight tabular-nums">
        {String(Math.floor(seconds / 60)).padStart(2, "0")}:{String(seconds % 60).padStart(2, "0")}
      </div>
      <p className="text-sm text-muted-foreground" role="status">
        {seconds ? "Leaving focus ends this timer." : "Session complete. Time for a break."}
      </p>
      <div className="flex gap-2">
        <Button
          variant="brand"
          disabled={!seconds}
          onClick={() => setEnd(end ? null : Date.now() + seconds * 1000)}
        >
          {end ? "Pause" : seconds === duration ? "Start focus" : "Resume"}
        </Button>
        <Button
          variant="outline"
          onClick={() => {
            setEnd(null);
            setSeconds(duration);
          }}
        >
          <RotateCcw />
          Reset
        </Button>
      </div>
      <Button variant="ghost" onClick={onExit}>
        <ArrowLeft />
        Return to card
      </Button>
    </div>
  );
}
