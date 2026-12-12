"use client";

import { useState, type PointerEvent } from "react";
import {
  ArrowRight,
  Check,
  CircleDashed,
  CircleDot,
  RotateCcw,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import styles from "./home.module.css";

const lanes = ["To do", "In progress", "Done"];
const positions = ["front", "right", "left"];
const icons = [CircleDashed, CircleDot, Check];
const cards = [
  { title: "Map the route", label: "Planning", art: styles.map },
  { title: "Scout the pass", label: "Fieldwork", art: styles.pass },
  { title: "Set up camp", label: "Base camp", art: styles.camp },
];

function tilt(event: PointerEvent<HTMLDivElement>) {
  if (event.pointerType !== "mouse") return;
  const el = event.currentTarget;
  const rect = el.getBoundingClientRect();
  el.style.setProperty("--yaw", `${((event.clientX - rect.left) / rect.width - 0.5) * 15}deg`);
  el.style.setProperty("--pitch", `${(0.5 - (event.clientY - rect.top) / rect.height) * 12}deg`);
}

export function Demo() {
  const [active, select] = useState(1);
  const [stages, update] = useState([0, 1, 2]);
  const stage = stages[active];
  const next = (stage + 1) % lanes.length;
  function advance() {
    update(stages.map((value, i) => (i === active ? next : value)));
  }

  return (
    <figure className={styles.demo} aria-label="Try a sample project">
      <div
        className={styles.scene}
        onPointerMove={tilt}
        onPointerLeave={(event) => {
          event.currentTarget.style.removeProperty("--yaw");
          event.currentTarget.style.removeProperty("--pitch");
        }}
      >
        <div className={styles.deck}>
          {cards.map(({ title, label, art }, i) => {
            const Icon = icons[stages[i]];
            const offset = (i - active + cards.length) % cards.length;
            return (
              <button
                key={title}
                type="button"
                data-place={positions[offset]}
                className={`${styles.card} ${art}`}
                onClick={() => (active === i ? advance() : select(i))}
              >
                <span className="sr-only">{active === i ? "Move card" : "Show card"}</span>
                <span className={styles.status}>
                  <Icon />
                  {lanes[stages[i]]}
                </span>
                <span className={styles.picture} />
                <span className={styles.title}>{title}</span>
                <span className={styles.label}>{label}</span>
                {active === i && <span className="sr-only">to {lanes[next]}</span>}
              </button>
            );
          })}
        </div>
      </div>
      <figcaption>
        <span className="sr-only" aria-live="polite">
          {cards[active].title} · {lanes[stage]}
        </span>
        <button aria-label="Previous card" onClick={() => select((active + 2) % 3)}>
          <ChevronLeft />
        </button>
        <button onClick={advance}>
          {stage === 2 ? "Reopen card" : stage === 0 ? "Start task" : "Move to Done"}
          {stage === 2 ? <RotateCcw /> : <ArrowRight />}
        </button>
        <button aria-label="Next card" onClick={() => select((active + 1) % 3)}>
          <ChevronRight />
        </button>
      </figcaption>
    </figure>
  );
}
