"use client";

import { useState } from "react";
import { wheelAngle } from "@/lib/games";

const SHADES = ["fill-primary", "fill-primary/70", "fill-primary/45", "fill-primary/25"];

/**
 * Колесо удачи (ADR-0078): участников выбирает сервер, колесо лишь докручивается до выбранного.
 * Картинка декоративная — имя выбранного объявляется текстом рядом.
 */
export function WheelSpinner({ players, chosenId }: { players: { id: string; nickname: string }[]; chosenId: string | null }) {
  const n = Math.max(players.length, 1);
  const at = players.findIndex((p) => p.id === chosenId);
  // Новый выбор — новый оборот; состояние меняется во время отрисовки (рекомендованный React способ вместо эффекта).
  const [spin, setSpin] = useState({ id: chosenId, angle: wheelAngle(0, at, n) });
  if (spin.id !== chosenId) setSpin({ id: chosenId, angle: wheelAngle(spin.angle, at, n, 4) });

  const r = 100;
  const point = (k: number) => {
    const a = (2 * Math.PI * k) / n - Math.PI / 2;
    return `${r + r * Math.cos(a)} ${r + r * Math.sin(a)}`;
  };

  return (
    <div className="relative size-56 shrink-0 sm:size-64" aria-hidden>
      <svg viewBox="0 0 200 200" className="size-full motion-safe:transition-transform motion-safe:duration-[3000ms] motion-safe:ease-out" style={{ transform: `rotate(${spin.angle}deg)` }}>
        {players.length <= 1 ? (
          <circle cx={r} cy={r} r={r} className="fill-primary" />
        ) : (
          players.map((p, k) => (
            <g key={p.id}>
              <path d={`M ${r} ${r} L ${point(k)} A ${r} ${r} 0 ${n === 2 ? 1 : 0} 1 ${point(k + 1)} Z`} className={`${SHADES[k % SHADES.length]} stroke-background`} />
              {n <= 16 ? (
                <text
                  x={r}
                  y={18}
                  transform={`rotate(${(360 / n) * (k + 0.5)} ${r} ${r})`}
                  textAnchor="middle"
                  className={`${k % SHADES.length < 2 ? "fill-primary-foreground" : "fill-foreground"} text-[11px] font-semibold`}
                >
                  {p.nickname.length > 10 ? `${p.nickname.slice(0, 9)}…` : p.nickname}
                </text>
              ) : null}
            </g>
          ))
        )}
      </svg>
      <span className="absolute -top-1 left-1/2 size-0 -translate-x-1/2 border-x-8 border-t-[14px] border-x-transparent border-t-destructive" />
    </div>
  );
}
