import Link from "next/link";
import { ArrowUpRight, PanelsTopLeft, HardDrive, SlidersHorizontal, Download } from "lucide-react";
import { Demo } from "./demo";
import styles from "./home.module.css";

export default function Home() {
  return (
    <main className={styles.home}>
      <header>
        <strong><PanelsTopLeft aria-hidden />kanban</strong>
        <Link href="/boards" prefetch={false}>Open workspace <ArrowUpRight size={17} /></Link>
      </header>
      <section>
        <div className={styles.copy}>
          <h1>See what’s<br />next.</h1>
          <p>A personal Kanban board for the work in front of you. Arrange cards, set deadlines and move things along.</p>
          <Link href="/boards" prefetch={false}>Open my boards <ArrowUpRight size={20} /></Link>
          <small>No account needed. Saved in this browser.</small>
        </div>
        <Demo />
      </section>
      <footer>
        <span><HardDrive /> Local storage</span>
        <span><SlidersHorizontal /> Custom columns</span>
        <span><Download /> JSON backups</span>
      </footer>
    </main>
  );
}
