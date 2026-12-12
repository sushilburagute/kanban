"use client";

import { useState } from "react";
import Link from "next/link";
import { CalendarDays } from "lucide-react";
import { Agenda, BoardPicker, Overview } from "@/components/overview/Agenda";
import { Button } from "@/components/ui/button";
import { useOverview, useToday } from "@/hooks/use-overview";
import { dailyAgenda, dayLabel } from "@/lib/workspace-overview";

export default function TodayPage() {
  const { boards, rows, ready } = useOverview();
  const today = useToday();
  const [selection, select] = useState("");
  const board = boards.find(({ id }) => id === selection);
  const agenda = dailyAgenda(board ? rows.filter((row) => row.board === board) : rows, today);
  const summary = [
    agenda["Due today"].length && `${agenda["Due today"].length} due today`,
    agenda.Overdue.length && `${agenda.Overdue.length} overdue`,
  ]
    .filter(Boolean)
    .join(" \u00b7 ");
  const sections = Object.entries(agenda).filter(([, cards]) => cards.length);

  return (
    <Overview
      title="Today"
      description={ready ? dayLabel(today, { dateStyle: "full" }) : "Loading your agenda…"}
      action={<BoardPicker boards={boards} value={board?.id ?? ""} onChange={select} />}
    >
      {ready && (
        <>
          <div className="relative isolate overflow-hidden rounded-2xl bg-[#113e32] px-6 py-7 text-[#f3f7f3] sm:px-8">
            <div className="absolute inset-y-0 right-0 -z-10 w-2/5 bg-[url('/pass.svg')] bg-cover bg-center [mask-image:linear-gradient(90deg,transparent,#000)]" />
            <p className="max-w-[74%] text-2xl font-semibold tracking-tight">
              {!boards.length
                ? "Start your first board"
                : !sections.length
                  ? "You’re all caught up"
                  : summary || "No deadlines today"}
            </p>
            <p className="mt-1 max-w-[75%] text-sm text-[#d5eade]">
              {!boards.length
                ? "Add a deadline to see a card here."
                : "See the next seven days and other high-priority work."}
            </p>
            <Button
              asChild
              size="sm"
              className="mt-5 bg-[#e4ffac] text-[#103f32] hover:bg-[#c3eb7e]"
            >
              {boards.length ? (
                <Link href="/calendar">
                  <CalendarDays />
                  See calendar
                </Link>
              ) : (
                <Link href="/boards">Go to boards</Link>
              )}
            </Button>
          </div>
          {sections.map(([title, cards]) => (
            <section key={title} className="space-y-3">
              <h2 className="text-lg font-semibold tracking-tight">
                {title}{" "}
                <span className="ml-1 text-sm font-normal text-muted-foreground">
                  {cards.length}
                </span>
              </h2>
              <Agenda rows={cards} today={today} />
            </section>
          ))}
        </>
      )}
    </Overview>
  );
}
