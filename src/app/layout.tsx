import type { Metadata, Viewport } from "next";
import "@fontsource-variable/archivo/index.css";
import "@fontsource/ibm-plex-mono/latin-400.css";
import "./globals.css";
import { ThemeProvider } from "@/components/contexts/ThemeProvider";
import { ServiceWorkerRegistration } from "@/components/ServiceWorkerRegistration";
import { GoogleAnalytics } from "@next/third-parties/google";

export const metadata: Metadata = {
  title: "Kanban — a signboard for your work",
  description: "A local-first kanban board. No sign-in, no sync, no noise.",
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
    { media: "(prefers-color-scheme: light)", color: "#e6e2dd" },
    { media: "(prefers-color-scheme: dark)", color: "#0d0b0c" },
  ],
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
    >
      <body className="antialiased">
        <ThemeProvider
          attribute="class"
          defaultTheme="dark"
          enableSystem
          disableTransitionOnChange
        >
          {children}
        </ThemeProvider>
        <ServiceWorkerRegistration />
        <GoogleAnalytics gaId="G-ZW5YN6VN7L" />
      </body>
    </html>
  );
}
