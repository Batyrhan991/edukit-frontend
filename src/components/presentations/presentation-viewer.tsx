"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useState, type KeyboardEvent } from "react";
import { Button } from "@/components/ui/button";
import type { Dictionary } from "@/i18n/dictionaries";
import { fmt } from "@/lib/format";
import type { Deck } from "@/lib/slides";
import { SlideView } from "./slide-view";

type T = Dictionary["presentation"];

/** Просмотр презентации: текущий слайд, заметки докладчика, миниатюры; ← и → листают слайды. */
export function PresentationViewer({ deck, t, imageSrc }: { deck: Deck; t: T; imageSrc?: (imageId: string) => string }) {
  const [index, setIndex] = useState(0);
  const total = deck.slides.length;
  const current = deck.slides[Math.min(index, total - 1)];
  const go = (next: number) => setIndex(Math.max(0, Math.min(total - 1, next)));
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "ArrowRight") go(index + 1);
    if (e.key === "ArrowLeft") go(index - 1);
  };
  if (!current) return null;

  return (
    <div className="space-y-4" data-testid="presentation-viewer">
      <div tabIndex={0} onKeyDown={onKey} className="space-y-3 outline-none focus-visible:ring-3 focus-visible:ring-ring/50" aria-roledescription="carousel">
        <SlideView slide={current} imageSrc={imageSrc} label={fmt(t.slideLabel, { n: String(index + 1), total: String(total) })} />
        <div className="flex items-center justify-between gap-2">
          <Button variant="outline" size="icon" onClick={() => go(index - 1)} disabled={index === 0} aria-label={t.prev}>
            <ChevronLeft aria-hidden />
          </Button>
          <p className="text-sm text-muted-foreground" aria-live="polite">
            {fmt(t.slideLabel, { n: String(index + 1), total: String(total) })}
          </p>
          <Button variant="outline" size="icon" onClick={() => go(index + 1)} disabled={index === total - 1} aria-label={t.next}>
            <ChevronRight aria-hidden />
          </Button>
        </div>
      </div>
      {current.notes ? (
        <section className="border border-border bg-card p-3 text-sm" data-testid="speaker-notes">
          <h3 className="font-medium">{t.speakerNotes}</h3>
          <p className="mt-1 whitespace-pre-line text-muted-foreground">{current.notes}</p>
        </section>
      ) : null}
      <nav aria-label={t.thumbnails}>
        <ol className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-5">
          {deck.slides.map((s, i) => (
            <li key={s.id}>
              <button
                type="button"
                onClick={() => setIndex(i)}
                aria-current={i === index ? "true" : undefined}
                aria-label={fmt(t.slideLabel, { n: String(i + 1), total: String(total) })}
                className={`block w-full outline-none focus-visible:ring-3 focus-visible:ring-ring/50 ${i === index ? "ring-2 ring-primary" : ""}`}
              >
                <SlideView slide={s} imageSrc={imageSrc} />
              </button>
            </li>
          ))}
        </ol>
      </nav>
    </div>
  );
}
