"use client";

import * as React from "react";
import { Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { trackEvent } from "@/lib/analytics";

export function ThemeToggle() {
  const { setTheme, resolvedTheme } = useTheme();

  const handleToggle = React.useCallback(() => {
    const next = resolvedTheme === "light" ? "dark" : "light";
    setTheme(next);
    trackEvent("theme_toggle", { theme: next });
  }, [setTheme, resolvedTheme]);

  return (
    <button
      type="button"
      title="Toggle theme"
      onClick={handleToggle}
      className="relative flex h-8 w-8 items-center justify-center rounded-md text-sidebar-foreground/70 transition-colors hover:bg-sidebar-accent hover:text-sidebar-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring"
    >
      <Sun className="h-4 w-4 rotate-0 scale-100 transition-all dark:-rotate-90 dark:scale-0" />
      <Moon className="absolute h-4 w-4 rotate-90 scale-0 transition-all dark:rotate-0 dark:scale-100" />
      <span className="sr-only">Toggle theme</span>
    </button>
  );
}
