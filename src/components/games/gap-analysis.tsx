"use client";

import { LoaderCircle, Sparkles } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { StatePanel } from "@/components/state-panel";
import { Button } from "@/components/ui/button";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { api, readProblem, type Credits, type Generation } from "@/lib/api/browser";
import { fmt } from "@/lib/format";
import { kspErrorKey } from "@/lib/ksp";

type T = Dictionary["games"]["room"]["analysis"];
type Errors = Dictionary["quiz"]["errors"];
const POLL_MS = 1500;
const newKey = () => crypto.randomUUID().replaceAll("-", "");

/**
 * AI-анализ пробелов по итогам комнаты (ADR-0082): 1 кредит; в AI уходит только сводка по вопросам, без ников.
 * Цену и баланс показываем до запуска; списание и проверку ответа делает сервер.
 */
export function GapAnalysis({ sessionId, locale, t, errors }: { sessionId: string; locale: Locale; t: T; errors: Errors }) {
  const [credits, setCredits] = useState<Credits | null>(null);
  const [generation, setGeneration] = useState<Generation | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const keyRef = useRef(newKey());
  const running = generation?.status === "Pending" || generation?.status === "Running";
  const result = generation?.status === "Succeeded" ? (generation.gameAnalysis ?? null) : null;
  const price = Number(credits?.prices.find((p) => p.tool === "game.analysis")?.credits ?? 1);

  useEffect(() => {
    void api("GET", "/credits").then(async (response) => {
      if (response.ok) setCredits((await response.json()) as Credits);
    });
  }, []);

  useEffect(() => {
    if (!generation || !running) return;
    const timer = setTimeout(async () => {
      const response = await api("GET", `/generations/${generation.id}`);
      if (!response.ok) return;
      const next = (await response.json()) as Generation;
      setGeneration(next);
      if (next.status === "Failed") setError(errors[kspErrorKey(next.errorCode) as keyof Errors] ?? errors.unknown);
    }, POLL_MS);
    return () => clearTimeout(timer);
  }, [generation, running, errors]);

  async function analyze() {
    setBusy(true);
    setError(null);
    const response = await api("POST", "/generators/game-analysis", { sessionId, language: locale }, { "Idempotency-Key": keyRef.current });
    setBusy(false);
    if (response.ok) {
      const created = (await response.json()) as Generation;
      keyRef.current = newKey();
      setGeneration(created);
      if (created.status === "Failed") setError(errors[kspErrorKey(created.errorCode) as keyof Errors] ?? errors.unknown);
      return;
    }
    const problem = await readProblem(response);
    setError(problem.errors?.sessionId ? t.noAnswers : (errors[kspErrorKey(problem.code, problem.status) as keyof Errors] ?? errors.unknown));
  }

  return (
    <section className="space-y-3 border-t border-border pt-4" aria-live="polite">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-semibold">{t.title}</h3>
          <p className="text-sm text-muted-foreground">{t.intro}</p>
        </div>
        {!result ? (
          <Button onClick={analyze} disabled={busy || running}>
            {busy || running ? <LoaderCircle aria-hidden className="animate-spin motion-reduce:animate-none" /> : <Sparkles aria-hidden />}
            {busy || running ? t.running : fmt(t.run, { price: String(price) })}
          </Button>
        ) : null}
      </div>
      {credits ? <p className="text-xs text-muted-foreground">{fmt(t.balance, { balance: String(credits.balance) })}</p> : null}
      {error ? <StatePanel variant="error" title={error} /> : null}
      {result ? (
        <div className="space-y-4">
          {generation?.mock ? <StatePanel variant="offline" title={t.mock} /> : null}
          <p>{result.summary}</p>
          {result.gaps.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t.noGaps}</p>
          ) : (
            <ol className="space-y-3">
              {result.gaps.map((gap, i) => (
                <li key={i} className="space-y-1 border-l-2 border-primary pl-3">
                  <p className="font-medium">{gap.topic}</p>
                  <p className="text-sm text-muted-foreground">{fmt(t.questions, { list: gap.questions.join(", ") })}</p>
                  <p className="text-sm">{gap.reason}</p>
                  <p className="text-sm">{fmt(t.recommendation, { text: gap.recommendation })}</p>
                </li>
              ))}
            </ol>
          )}
          {result.lessonIdeas.length > 0 ? (
            <div className="space-y-1">
              <p className="font-medium">{t.ideas}</p>
              <ul className="list-disc space-y-1 pl-5 text-sm">
                {result.lessonIdeas.map((idea, i) => (
                  <li key={i}>{idea}</li>
                ))}
              </ul>
            </div>
          ) : null}
          {result.warnings.length > 0 ? (
            <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
              {result.warnings.map((w, i) => (
                <li key={i}>{w}</li>
              ))}
            </ul>
          ) : null}
          <p className="text-xs text-muted-foreground">{t.noGrades}</p>
        </div>
      ) : null}
    </section>
  );
}
