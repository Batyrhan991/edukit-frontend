"use client";

import { FileInput, Plus, X } from "lucide-react";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import type { Dictionary } from "@/i18n/dictionaries";
import { api, type Schemas } from "@/lib/api/browser";
import { blankQuestion, fromQuiz, MAX_OPTIONS, MAX_QUESTIONS, totalPoints, type Question } from "@/lib/assignment-quiz";
import { MAX_SCORE } from "@/lib/assignments";
import { fmt, formatDateTime } from "@/lib/format";
import { QUIZ_TYPES, type QuizType } from "@/lib/quiz";

type T = Dictionary["assignments"]["test"];
type Labels = Dictionary["quiz"];

const fieldClass =
  "h-10 w-full rounded-sm border border-input bg-card px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-60 md:text-sm";
const areaClass = `${fieldClass} h-auto min-h-20 py-2`;

/**
 * Вопросы теста (ADR-0091): вручную или из готового AI-теста. started — кто-то уже начал: сервер примет только новый ключ,
 * поэтому остальные поля закрыты.
 */
export function QuizEditor({ t, labels, locale, questions, started, onChange }: { t: T; labels: Labels; locale: string; questions: Question[]; started: boolean; onChange: (questions: Question[]) => void }) {
  const set = (index: number, patch: Partial<Question>) => onChange(questions.map((q, i) => (i === index ? { ...q, ...patch } : q)));

  return (
    <div className="space-y-4" data-testid="quiz-editor">
      <p className="text-sm text-muted-foreground">{started ? t.started : t.hint}</p>
      {questions.map((q, i) => (
        <QuestionFields key={i} t={t} labels={labels} n={i + 1} question={q} started={started} onChange={(patch) => set(i, patch)} onRemove={() => onChange(questions.filter((_, j) => j !== i))} />
      ))}
      {questions.length > 0 ? <p className="text-sm font-medium tabular-nums">{fmt(t.total, { n: String(totalPoints(questions)), max: String(MAX_SCORE) })}</p> : null}
      {started ? null : (
        <div className="flex flex-wrap gap-2">
          {questions.length < MAX_QUESTIONS ? (
            <Button type="button" variant="outline" onClick={() => onChange([...questions, blankQuestion(questions.at(-1)?.type ?? "single")])}>
              <Plus className="size-4" aria-hidden />
              {t.add}
            </Button>
          ) : null}
          {questions.length === 0 ? <ImportQuiz t={t} locale={locale} onImport={onChange} /> : null}
        </div>
      )}
    </div>
  );
}

function QuestionFields({ t, labels, n, question: q, started, onChange, onRemove }: { t: T; labels: Labels; n: number; question: Question; started: boolean; onChange: (patch: Partial<Question>) => void; onRemove: () => void }) {
  const id = useId();
  const choice = q.type === "single" || q.type === "multiple";
  const toggle = (index: number) =>
    onChange({ correct: q.type === "single" ? [index] : q.correct.includes(index) ? q.correct.filter((c) => c !== index) : [...q.correct, index].sort((a, b) => a - b) });
  const dropOption = (index: number) => {
    const correct = q.correct.filter((c) => c !== index).map((c) => (c > index ? c - 1 : c));
    onChange({ options: q.options.filter((_, i) => i !== index), correct: q.type === "single" && correct.length === 0 ? [0] : correct });
  };

  return (
    <fieldset className="space-y-3 border border-border p-4">
      <legend className="px-1 text-sm font-medium">{fmt(labels.questionTitle, { n: String(n) })}</legend>
      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-0 flex-1 basis-40 space-y-1">
          <label htmlFor={`${id}-type`} className="text-sm">
            {t.type}
          </label>
          <select id={`${id}-type`} className={fieldClass} value={q.type} disabled={started} onChange={(e) => onChange(blankQuestion(e.target.value as QuizType, q.text, q.points))}>
            {QUIZ_TYPES.map((type) => (
              <option key={type} value={type}>
                {labels.types[type]}
              </option>
            ))}
          </select>
        </div>
        <div className="w-20 space-y-1">
          <label htmlFor={`${id}-points`} className="text-sm">
            {labels.colPoints}
          </label>
          <input id={`${id}-points`} type="number" min={1} max={MAX_SCORE} required disabled={started} className={fieldClass} value={q.points || ""} onChange={(e) => onChange({ points: Number(e.target.value) })} />
        </div>
        {started ? null : (
          <Button type="button" variant="ghost" size="icon" aria-label={fmt(t.remove, { n: String(n) })} onClick={onRemove}>
            <X className="size-4" aria-hidden />
          </Button>
        )}
      </div>
      <div className="space-y-1">
        <label htmlFor={`${id}-text`} className="text-sm">
          {t.text}
        </label>
        <textarea id={`${id}-text`} className={areaClass} value={q.text} maxLength={2000} required disabled={started} onChange={(e) => onChange({ text: e.target.value })} />
        {q.type === "fill" ? <p className="text-xs text-muted-foreground">{t.gapHint}</p> : null}
      </div>

      {choice ? (
        <div className="space-y-2" role="group" aria-label={t.options}>
          <p className="text-sm">{t.options}</p>
          {q.options.map((option, i) => (
            <div key={i} className="flex items-center gap-2">
              <input
                type={q.type === "single" ? "radio" : "checkbox"}
                name={`${id}-correct`}
                className="size-5 shrink-0 accent-primary"
                aria-label={fmt(t.correct, { n: String(i + 1) })}
                checked={q.correct.includes(i)}
                required={q.type === "multiple" && q.correct.length === 0}
                onChange={() => toggle(i)}
              />
              <input className={fieldClass} aria-label={fmt(t.option, { n: String(i + 1) })} placeholder={fmt(t.option, { n: String(i + 1) })} value={option} maxLength={500} required disabled={started} onChange={(e) => onChange({ options: q.options.map((o, j) => (j === i ? e.target.value : o)) })} />
              {started || q.options.length <= 2 ? null : (
                <Button type="button" variant="ghost" size="icon" aria-label={fmt(t.removeOption, { n: String(i + 1) })} onClick={() => dropOption(i)}>
                  <X className="size-4" aria-hidden />
                </Button>
              )}
            </div>
          ))}
          {started || q.options.length >= MAX_OPTIONS ? null : (
            <Button type="button" variant="ghost" onClick={() => onChange({ options: [...q.options, ""] })}>
              <Plus className="size-4" aria-hidden />
              {t.addOption}
            </Button>
          )}
        </div>
      ) : q.type === "matching" ? (
        <div className="space-y-2" role="group" aria-label={t.pairs}>
          <p className="text-sm">{t.pairs}</p>
          {q.pairs.map((pair, i) => (
            <div key={i} className="flex items-center gap-2">
              {(["left", "right"] as const).map((side) => (
                <input
                  key={side}
                  className={fieldClass}
                  aria-label={fmt(side === "left" ? t.left : t.right, { n: String(i + 1) })}
                  placeholder={fmt(side === "left" ? t.left : t.right, { n: String(i + 1) })}
                  value={pair[side]}
                  maxLength={500}
                  required
                  disabled={started}
                  onChange={(e) => onChange({ pairs: q.pairs.map((p, j) => (j === i ? { ...p, [side]: e.target.value } : p)) })}
                />
              ))}
              {started || q.pairs.length <= 2 ? null : (
                <Button type="button" variant="ghost" size="icon" aria-label={fmt(t.removePair, { n: String(i + 1) })} onClick={() => onChange({ pairs: q.pairs.filter((_, j) => j !== i) })}>
                  <X className="size-4" aria-hidden />
                </Button>
              )}
            </div>
          ))}
          {started || q.pairs.length >= MAX_OPTIONS ? null : (
            <Button type="button" variant="ghost" onClick={() => onChange({ pairs: [...q.pairs, { left: "", right: "" }] })}>
              <Plus className="size-4" aria-hidden />
              {t.addPair}
            </Button>
          )}
        </div>
      ) : (
        <div className="space-y-1">
          <label htmlFor={`${id}-answer`} className="text-sm">
            {q.type === "open" || q.type === "extended" ? t.sample : labels.colAnswer}
          </label>
          {q.type === "true_false" ? (
            <select id={`${id}-answer`} className={fieldClass} value={q.answer} onChange={(e) => onChange({ answer: e.target.value })}>
              <option value="true">{labels.trueLabel}</option>
              <option value="false">{labels.falseLabel}</option>
            </select>
          ) : q.type === "fill" ? (
            <input id={`${id}-answer`} className={fieldClass} value={q.answer} maxLength={2000} required aria-describedby={`${id}-answer-hint`} onChange={(e) => onChange({ answer: e.target.value })} />
          ) : (
            <textarea id={`${id}-answer`} className={areaClass} value={q.answer} maxLength={2000} aria-describedby={`${id}-answer-hint`} onChange={(e) => onChange({ answer: e.target.value })} />
          )}
          {q.type === "true_false" ? null : (
            <p id={`${id}-answer-hint`} className="text-xs text-muted-foreground">
              {q.type === "fill" ? t.fillHint : t.sampleHint}
            </p>
          )}
        </div>
      )}
    </fieldset>
  );
}

/** Взять вопросы из своего готового AI-теста (история генераций за 30 дней). */
function ImportQuiz({ t, locale, onImport }: { t: T; locale: string; onImport: (questions: Question[]) => void }) {
  const [items, setItems] = useState<Schemas["GenerationListItem"][] | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function load<R>(path: string, done: (data: R) => void) {
    setBusy(true);
    setFailed(false);
    const response = await api("GET", path);
    setBusy(false);
    if (response.ok) done((await response.json()) as R);
    else setFailed(true);
  }

  const open = () => load<Schemas["GenerationListItem"][]>("/generations?limit=100", (list) => setItems(list.filter((g) => g.tool === "test" && g.status === "Succeeded")));
  const pick = (generationId: string) =>
    load<Schemas["GenerationResponse"]>(`/generations/${generationId}`, (g) => {
      if (g.test) onImport(fromQuiz(g.test));
      else setFailed(true);
    });

  return (
    <>
      <Button type="button" variant="outline" disabled={busy} onClick={open}>
        <FileInput className="size-4" aria-hidden />
        {t.import}
      </Button>
      {failed ? (
        <p role="alert" className="w-full text-sm text-destructive">
          {t.importFailed}
        </p>
      ) : null}
      {items ? (
        items.length === 0 ? (
          <p role="status" className="w-full text-sm text-muted-foreground">
            {t.importEmpty}
          </p>
        ) : (
          <ul className="w-full divide-y divide-border border border-border" data-testid="quiz-import">
            {items.map((g) => (
              <li key={g.id}>
                <button type="button" disabled={busy} className="flex min-h-10 w-full items-center justify-between gap-4 px-3 py-2 text-left text-sm hover:bg-muted" onClick={() => pick(g.id)}>
                  <span className="min-w-0 break-words">{g.title}</span>
                  <span className="shrink-0 text-xs text-muted-foreground">{formatDateTime(g.createdAt, locale)}</span>
                </button>
              </li>
            ))}
          </ul>
        )
      ) : null}
    </>
  );
}
