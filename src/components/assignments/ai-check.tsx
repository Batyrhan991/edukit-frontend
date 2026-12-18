"use client";

import { LoaderCircle, Sparkles } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { StatePanel } from "@/components/state-panel";
import { Button } from "@/components/ui/button";
import type { Dictionary } from "@/i18n/dictionaries";
import { api, readProblem, type Credits, type Generation } from "@/lib/api/browser";
import { fmt } from "@/lib/format";
import { kspErrorKey } from "@/lib/ksp";

type T = Dictionary["assignments"];
type Errors = Dictionary["quiz"]["errors"];
const POLL_MS = 1500;
const newKey = () => crypto.randomUUID().replaceAll("-", "");

/**
 * AI-проверка работы (ADR-0093): черновик только для учителя, оценку публикует он сам. initial — последняя проверка
 * этой сдачи. Готовый результат страница перечитывает с сервера, чтобы баллы попали и в форму оценки.
 */
export function AiCheck({
  t,
  errors,
  locale,
  orgId,
  assignmentId,
  studentId,
  version,
  hasPhoto,
  initial,
}: {
  t: T;
  errors: Errors;
  locale: string;
  orgId: string;
  assignmentId: string;
  studentId: string;
  version: number;
  hasPhoto: boolean;
  initial: Generation | null;
}) {
  const a = t.ai;
  const router = useRouter();
  const [credits, setCredits] = useState<Credits | null>(null);
  const [generation, setGeneration] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const keyRef = useRef(newKey());
  const running = generation?.status === "Pending" || generation?.status === "Running";
  const result = generation?.status === "Succeeded" ? (generation.assessmentCheck ?? null) : null;
  const price = credits?.prices.find((p) => p.tool === (hasPhoto ? "assessment.check.photo" : "assessment.check"))?.credits;
  const failure = error ?? (generation?.status === "Failed" ? aiError(generation.errorCode) : null);

  function aiError(code: string | null | undefined, status?: number): string {
    if (code === "assignments.empty") return a.nothing;
    return (t.errors as Record<string, string>)[code ?? ""] ?? errors[kspErrorKey(code, status) as keyof Errors] ?? errors.unknown;
  }

  useEffect(() => {
    void api("GET", "/credits").then(async (response) => {
      if (response.ok) setCredits((await response.json()) as Credits);
    });
  }, [generation?.status]);

  useEffect(() => {
    if (!generation || !running) return;
    const timer = setTimeout(async () => {
      const response = await api("GET", `/generations/${generation.id}`).catch(() => null);
      // Новый объект и при сбое связи: иначе опрос остановится.
      const next = response?.ok ? ((await response.json()) as Generation) : { ...generation };
      setGeneration(next);
      if (next.status === "Succeeded") router.refresh();
    }, POLL_MS);
    return () => clearTimeout(timer);
  }, [generation, running, router]);

  async function check() {
    setBusy(true);
    setError(null);
    const response = await api("POST", `/organizations/${orgId}/assignments/${assignmentId}/submissions/${studentId}/ai-check`, { version, language: locale }, { "Idempotency-Key": keyRef.current });
    setBusy(false);
    if (response.ok) {
      keyRef.current = newKey();
      setGeneration((await response.json()) as Generation);
      return;
    }
    const problem = await readProblem(response);
    setError(aiError(problem.code, problem.status));
  }

  return (
    <section className="space-y-3 border-t border-border pt-4" aria-labelledby="ai-title" aria-live="polite" data-testid="ai-check">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 sm:max-w-xl">
          <h3 id="ai-title" className="font-semibold">
            {a.title}
          </h3>
          <p className="text-sm text-muted-foreground">{a.intro}</p>
        </div>
        <Button type="button" variant={result ? "outline" : "default"} onClick={check} disabled={busy || running || price === undefined}>
          {busy || running ? <LoaderCircle aria-hidden className="animate-spin motion-reduce:animate-none" /> : <Sparkles aria-hidden />}
          {busy || running ? a.running : fmt(result ? a.again : a.run, { price: String(price ?? "…") })}
        </Button>
      </div>
      {credits ? <p className="text-xs text-muted-foreground">{fmt(a.balance, { balance: String(credits.balance) })}</p> : null}
      {failure ? <StatePanel variant="error" title={failure} /> : null}
      {result ? (
        <div className="space-y-4">
          {generation?.mock ? <StatePanel variant="offline" title={a.mock} /> : null}
          {result.confidence === "low" ? <StatePanel variant="error" title={a.low} /> : null}
          <p className="text-sm">
            {a.confidence}: {(a.levels as Record<string, string>)[result.confidence] ?? result.confidence}
          </p>
          <ul className="divide-y divide-border border border-border text-sm">
            {result.parts.map((p, i) => (
              <li key={i} className="space-y-1 px-3 py-2">
                <div className="flex justify-between gap-4 font-medium">
                  <span className="min-w-0 break-words">{p.name || a.whole}</span>
                  <span className="shrink-0 tabular-nums">{fmt(t.grade.of, { n: String(p.points), max: String(p.maxPoints) })}</span>
                </div>
                <p className="break-words text-muted-foreground">{p.reasoning}</p>
              </li>
            ))}
          </ul>
          <div>
            <h4 className="text-sm font-medium text-muted-foreground">{a.comment}</h4>
            <p className="whitespace-pre-wrap break-words">{result.comment}</p>
          </div>
          {result.warnings.length > 0 ? (
            <div>
              <h4 className="text-sm font-medium text-muted-foreground">{a.warnings}</h4>
              <ul className="list-disc space-y-1 pl-5 text-sm">
                {result.warnings.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            </div>
          ) : null}
          {result.recognizedText ? (
            <details>
              <summary className="min-h-10 cursor-pointer text-sm text-primary">{a.recognized}</summary>
              <p className="whitespace-pre-wrap break-words border-l-2 border-border pl-3 text-sm">{result.recognizedText}</p>
            </details>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
