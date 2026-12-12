import type { Metadata, Viewport } from "next";
import "@fontsource-variable/archivo/index.css";
import "@fontsource/ibm-plex-mono/latin-400.css";
import "./globals.css";
import { ThemeProvider } from "@/components/contexts/ThemeProvider";
import { ServiceWorkerRegistration } from "@/components/ServiceWorkerRegistration";

export const metadata: Metadata = {
  title: "Kanban | Personal project boards",
  description: "A local-first kanban board. Plan your day and keep your work in this browser.",
  applicationName: "Kanban",
  appleWebApp: {
    capable: true,
    title: "Kanban",
    statusBarStyle: "default",
  },
};

// Mirrors --background in globals.css for each theme. Keep in lockstep.
export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f3f7f3" },
    { media: "(prefers-color-scheme: dark)", color: "#0a1b17" },
  ],
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="antialiased">
        <ThemeProvider
          attribute="class"
          defaultTheme="light"
          enableSystem
          disableTransitionOnChange
        >
          {children}
        </ThemeProvider>
        <ServiceWorkerRegistration />
      </body>
    </html>
  );
}
