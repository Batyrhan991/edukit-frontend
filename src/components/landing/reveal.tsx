"use client";

import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";

type From = "left" | "right" | "bottom";

/**
 * Появление при прокрутке (ADR-0064): блок, который ещё ниже экрана, прячется и при подходе к нему плавно
 * выезжает сбоку. То, что видно сразу, не прячется — без мигания; без JavaScript и при «уменьшении движения»
 * всё видно как обычно. Анимируются только transform, opacity и filter.
 */
export function Reveal({ from = "left", delay = 0, className, children }: { from?: From; delay?: number; className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window)) return;
    if (el.getBoundingClientRect().top < window.innerHeight * 0.92) return; // уже на экране
    el.dataset.reveal = "pending";
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          el.dataset.reveal = "in";
          observer.disconnect();
        }
      },
      { rootMargin: "0px 0px -12% 0px", threshold: 0.1 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={ref} data-reveal-from={from} className={className} style={{ "--reveal-delay": `${delay}ms` } as CSSProperties}>
      {children}
    </div>
  );
}
