"use client";

import { useWorkspaceStore } from "@/store/workspace";
import { Toaster } from "@/components/ui/toaster";
import { SidebarProvider } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/ui/app-sidebar";
import { BackupSchedule } from "@/components/BackupSchedule";
import { WorkspaceToolbar } from "@/components/ui/trigger";

export default function WorkspaceLayout({ children }: { children: React.ReactNode }) {
  const failed = useWorkspaceStore((state) => state.readFailed);
  if (failed) {
    return (
      <main className="mx-auto max-w-lg space-y-4 px-6 py-24" role="alert">
        <h1 className="text-3xl font-bold">Cannot read this workspace</h1>
        <p>
          Editing is paused to protect your saved cards. Check that this site can use browser
          storage, then reload.
        </p>
        <button
          className="rounded-md bg-brand px-4 py-2 text-brand-foreground"
          onClick={() => window.location.reload()}
        >
          Reload workspace
        </button>
      </main>
    );
  }

  return (
    <SidebarProvider>
      <AppSidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <WorkspaceToolbar />
        {children}
      </div>
      <BackupSchedule />
      <Toaster />
    </SidebarProvider>
  );
}
