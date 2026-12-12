import Link from "next/link";
import { ArrowUpRight, Columns3, HardDrive, CalendarCheck2 } from "lucide-react";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Demo } from "./demo";
import styles from "./home.module.css";

export default function Home() {
  return (
    <main className={styles.home}>
      <header>
        <strong>
          <span aria-hidden>k</span>kanban
        </strong>
        <nav>
          <ThemeToggle />
          <Link href="/boards" prefetch={false}>
            Open workspace <ArrowUpRight size={17} />
          </Link>
        </nav>
      </header>
      <section aria-label="Personal Kanban">
        <div className={styles.copy}>
          <h1>
            A clear view
            <br />
            of your work.
          </h1>
          <p>
            Plan a project, set deadlines and move cards from to do to done. Your boards stay in
            this browser.
          </p>
          <Link href="/boards" prefetch={false}>
            Open my boards <ArrowUpRight size={21} />
          </Link>
          <small>No account needed</small>
        </div>
        <Demo />
      </section>
      <footer>
        <div>
          <Columns3 />
          <h2>Make your own columns</h2>
          <p>Reorder stages and choose which ones count as done.</p>
        </div>
        <div>
          <CalendarCheck2 />
          <h2>Find what’s due</h2>
          <p>See today’s tasks, overdue cards and the week ahead across all boards.</p>
        </div>
        <div>
          <HardDrive />
          <h2>Keep a copy</h2>
          <p>Export all your boards to one file and restore them in another browser.</p>
        </div>
      </footer>
    </main>
  );
}
