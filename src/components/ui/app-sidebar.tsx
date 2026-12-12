"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import * as React from "react";
import { ThemeToggle } from "@/components/ThemeToggle";
import {
  BarChart3,
  CalendarDays,
  History,
  Plus,
  Settings,
  SunMedium,
  Trash2,
  X,
} from "lucide-react";

import { CreateBoardDialog, DeleteBoardDialog } from "@/components/boards/BoardDialogs";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupAction,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuAction,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSkeleton,
  SidebarSeparator,
  useSidebar,
} from "@/components/ui/sidebar";
import { useWorkspaceHydration } from "@/hooks/use-workspace";
import { useWorkspaceStore } from "@/store/workspace";
import { cn } from "@/lib/utils";
import type { KanbanBoard } from "@/types/kanban";

export function AppSidebar() {
  const { setOpenMobile } = useSidebar();
  const hydrated = useWorkspaceHydration();
  const boards = useWorkspaceStore((state) => state.boards);
  const pathname = usePathname();

  const [createOpen, setCreateOpen] = React.useState(false);
  const [boardToDelete, setBoardToDelete] = React.useState<KanbanBoard | null>(null);

  return (
    <>
      <Sidebar>
        <SidebarContent
          onClick={(event) => {
            if ((event.target as HTMLElement).closest("a")) setOpenMobile(false);
          }}
        >
          <SidebarGroup>
            <div className="flex items-center justify-between gap-2 px-1 pt-3">
              <Wordmark />
              <div className="flex items-center gap-1">
                <ThemeToggle />
                <button
                  aria-label="Close sidebar"
                  className="grid size-9 place-items-center rounded-md hover:bg-accent md:hidden"
                  onClick={() => setOpenMobile(false)}
                >
                  <X size={17} />
                </button>
              </div>
            </div>
          </SidebarGroup>

          <SidebarGroup>
            <nav aria-label="Workspace">
              <SidebarMenu>
                <NavItem
                  href="/today"
                  icon={<SunMedium />}
                  label="Today"
                  active={pathname === "/today"}
                />
                <NavItem
                  href="/calendar"
                  icon={<CalendarDays />}
                  label="Calendar"
                  active={pathname === "/calendar"}
                />
                <NavItem
                  href="/stats"
                  icon={<BarChart3 />}
                  label="Stats"
                  active={pathname === "/stats"}
                />
                <NavItem
                  href="/history"
                  icon={<History />}
                  label="History"
                  active={pathname === "/history"}
                />
                <NavItem
                  href="/settings"
                  icon={<Settings />}
                  label="Settings"
                  active={pathname === "/settings"}
                />
              </SidebarMenu>
            </nav>
          </SidebarGroup>

          <SidebarSeparator />
          <SidebarGroup>
            <SidebarGroupLabel className="eyebrow flex items-center justify-between text-muted-foreground">
              <span>Boards</span>
              <SidebarGroupAction
                title="New board"
                type="button"
                onClick={() => {
                  setOpenMobile(false);
                  setCreateOpen(true);
                }}
                className="h-7 w-7 rounded-md text-sidebar-foreground/70 transition-colors hover:bg-sidebar-accent hover:text-sidebar-foreground"
              >
                <Plus className="h-4 w-4" />
                <span className="sr-only">New board</span>
              </SidebarGroupAction>
            </SidebarGroupLabel>
            <SidebarGroupContent className="mt-2">
              {!hydrated ? (
                <div className="space-y-2">
                  {Array.from({ length: 3 }).map((_, index) => (
                    <SidebarMenuSkeleton key={index} showIcon />
                  ))}
                </div>
              ) : boards.length === 0 ? (
                <p className="px-2 py-1 text-xs text-muted-foreground">
                  No boards yet. Create one to get moving.
                </p>
              ) : (
                <SidebarMenu>
                  {boards.map((board) => {
                    const href = `/boards/${board.id}`;
                    const isActive = pathname === href;

                    return (
                      <SidebarMenuItem key={board.id} className="group/board flex items-center">
                        <SidebarMenuButton asChild className="h-11 md:h-9">
                          <Link
                            href={href}
                            aria-current={isActive ? "page" : undefined}
                            className={cn(
                              "flex min-w-0 flex-1 items-center gap-2.5 rounded-md px-2 py-1.5 text-sm transition-colors",
                              isActive
                                ? "bg-sidebar-accent font-medium text-sidebar-accent-foreground"
                                : "text-sidebar-foreground/85 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                            )}
                          >
                            {board.icon ? (
                              <span aria-hidden>{board.icon}</span>
                            ) : (
                              <span
                                aria-hidden
                                className="size-2.5 shrink-0 rounded-sm bg-brand"
                                style={{ backgroundColor: board.accent }}
                              />
                            )}
                            <span className="truncate">{board.name}</span>
                          </Link>
                        </SidebarMenuButton>
                        <SidebarMenuAction asChild showOnHover>
                          <button
                            type="button"
                            className="text-muted-foreground transition-colors hover:text-destructive"
                            onClick={(event) => {
                              event.preventDefault();
                              event.stopPropagation();
                              setOpenMobile(false);
                              setBoardToDelete(board);
                            }}
                          >
                            <Trash2 className="h-4 w-4" />
                            <span className="sr-only">Delete board {board.name}</span>
                          </button>
                        </SidebarMenuAction>
                      </SidebarMenuItem>
                    );
                  })}
                </SidebarMenu>
              )}
            </SidebarGroupContent>
          </SidebarGroup>
        </SidebarContent>

        <SidebarFooter className="border-t border-sidebar-border py-3">
          <p className="px-2 text-[11px] leading-relaxed text-muted-foreground">
            Stored in this browser.
            <br />
            Made by{" "}
            <a
              href="https://sush.dev/"
              target="_blank"
              rel="noreferrer"
              className="underline underline-offset-2 hover:text-sidebar-foreground"
            >
              sush
            </a>
            {" · "}
            <a
              href="https://sush.dev/articles"
              target="_blank"
              rel="noreferrer"
              className="underline underline-offset-2 hover:text-sidebar-foreground"
            >
              how it&apos;s made
            </a>
          </p>
        </SidebarFooter>
      </Sidebar>

      <CreateBoardDialog open={createOpen} onOpenChange={setCreateOpen} />
      <DeleteBoardDialog board={boardToDelete} onClose={() => setBoardToDelete(null)} />
    </>
  );
}

function Wordmark() {
  return (
    <Link
      href="/"
      className="flex items-center gap-2 rounded-md px-1 py-1 transition-opacity hover:opacity-80"
    >
      <span className="flex size-7 items-center justify-center rounded-[4px] bg-sidebar-primary font-mono text-sm font-semibold text-sidebar-primary-foreground">
        k
      </span>
      <span className="text-lg font-bold tracking-tight text-sidebar-foreground">kanban</span>
    </Link>
  );
}

function NavItem({
  href,
  icon,
  label,
  active,
}: {
  href: string;
  icon: React.ReactNode;
  label: string;
  active: boolean;
}) {
  return (
    <SidebarMenuItem>
      <SidebarMenuButton asChild className="h-11 md:h-9">
        <Link
          href={href}
          aria-current={active ? "page" : undefined}
          className={cn(
            "flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-sm transition-colors [&_svg]:size-4",
            active
              ? "bg-sidebar-accent font-medium text-sidebar-accent-foreground"
              : "text-sidebar-foreground/85 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
          )}
        >
          {icon}
          <span className="truncate">{label}</span>
        </Link>
      </SidebarMenuButton>
    </SidebarMenuItem>
  );
}
