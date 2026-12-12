"use client";

import { useState } from "react";
import { ArrowRight, Check, Circle, CircleDashed, CircleDot, RotateCcw } from "lucide-react";
import styles from "./home.module.css";

const lanes = ["To do", "In progress", "Done"];
const icons = [CircleDashed, CircleDot, Check];

export function Demo() {
  const [stage, setStage] = useState(1);
  const next = (stage + 1) % lanes.length;
  return (
    <figure className={styles.demo}>
      <div className={styles.board}>
        <div className={styles.title}>
          <span>Field notes</span>
          <span>Photo journal</span>
        </div>
        <div className={styles.lanes}>
          {lanes.map((lane, i) => {
            const Icon = icons[i];
            return (
              <div key={lane}>
                <div className={styles.lane}><Icon />{lane}<span>{stage === i ? 2 : 1}</span></div>
                <div className={styles.print}>
                  <Landscape index={i} />
                  {["Scout the coast", "Select frames", "Develop film"][i]}
                  <small>{i === 2 ? <Check /> : <Circle />} {["Planning", "Editing", "Studio"][i]}</small>
                </div>
              </div>
            );
          })}
          <button type="button" className={styles.ticket} style={{ left: `${stage * 34}%` }}
            onClick={() => setStage(next)} aria-label={`Move Print proofs to ${lanes[next]}`}>
            <span>Print proofs</span>
            <small>{stage === 2 ? "Complete" : "Studio"} {stage === 2 ? <RotateCcw /> : <ArrowRight />}</small>
          </button>
        </div>
      </div>
      <figcaption>
        <span aria-live="polite">Print proofs · {lanes[stage]}</span>
        <button type="button" onClick={() => setStage(next)}>
          {stage === 2 ? "Restart demo" : `Move to ${lanes[next]}`}
          {stage === 2 ? <RotateCcw /> : <ArrowRight />}
        </button>
      </figcaption>
    </figure>
  );
}

function Landscape({ index }: { index: number }) {
  return (
    <svg aria-hidden viewBox="0 0 160 100">
      <defs>
        <linearGradient id={`sky${index}`} x2="0" y2="1">
          <stop stopColor={["#594d49", "#ae4427", "#928785"][index]} />
          <stop offset="1" stopColor={index === 1 ? "#ffb276" : "#f6e6d4"} />
        </linearGradient>
      </defs>
      <rect width="160" height="100" fill={`url(#sky${index})`} />
      <circle cx={[45,103,80][index]} cy={[36,44,48][index]} r={index === 1 ? 26 : 15} fill="#fff2da" />
      <g transform={index === 2 ? "translate(160 0) scale(-1 1)" : undefined}>
        <path fill="#342c2a" opacity=".45" d="M0 57 24 49 51 58 88 38 122 59 160 41V100H0Z" />
        <path fill="#302625" d={index === 1 ? "M0 57 32 43 94 73 160 51V100H0Z" : "M0 75 61 59 79 61 132 22 160 37V100H0Z"} />
        <path fill="#161313" d="M0 52 17 56 48 74 81 80 130 60 160 57V100H0Z" />
      </g>
    </svg>
  );
}
