"use client";

import { useId } from "react";
import type { Dictionary } from "@/i18n/dictionaries";
import { rightColumn, type Answer, type Question } from "@/lib/assignment-quiz";
import type { Schemas } from "@/lib/api/browser";
import { fmt } from "@/lib/format";

type T = Dictionary["assignments"]["test"];
type Labels = Dictionary["quiz"];
type QuestionView = Schemas["QuestionView"];

const fieldClass =
  "h-10 w-full rounded-sm border border-input bg-card px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-60";

/** Вопросы теста с полями ответа; disabled — только просмотр сданного. */
export function QuizAnswers({ t, labels, questions, answers, disabled, onChange }: { t: T; labels: Labels; questions: QuestionView[]; answers: Answer[]; disabled: boolean; onChange?: (answers: Answer[]) => void }) {
  const id = useId();
  const set = (index: number, answer: Answer) => onChange?.(answers.map((a, i) => (i === index ? answer : a)));

  return (
    <ol className="space-y-6" data-testid="quiz-answers">
      {questions.map((q, i) => {
        const { choices, texts } = answers[i];
        const name = `${id}-${i}`;
        const choose = (next: number[]) => set(i, { choices: next, texts: [] });
        // Сохраняется столько текстов, сколько полей: пустые остаются на своих местах.
        const write = (field: number, count: number, value: string) => set(i, { choices: [], texts: Array.from({ length: count }, (_, j) => (j === field ? value : (texts[j] ?? ""))) });
        return (
          <li key={i}>
            <fieldset disabled={disabled} className="space-y-3">
              <legend className="font-medium">
                {fmt(labels.questionTitle, { n: String(i + 1) })} <span className="font-normal text-muted-foreground">({fmt(labels.points, { n: String(q.points) })})</span>
              </legend>
              <p className="whitespace-pre-wrap break-words">{q.text}</p>
              {q.type === "single" || q.type === "multiple" ? (
                <div>
                  <p className="text-sm text-muted-foreground">{q.type === "single" ? labels.chooseOne : labels.chooseMany}</p>
                  {q.options.map((option, j) => (
                    <label key={j} className="flex min-h-11 items-center gap-3 py-1">
                      <input
                        type={q.type === "single" ? "radio" : "checkbox"}
                        name={name}
                        className="size-5 shrink-0 accent-primary"
                        checked={choices.includes(j)}
                        onChange={() => choose(q.type === "single" ? [j] : choices.includes(j) ? choices.filter((c) => c !== j) : [...choices, j])}
                      />
                      <span className="min-w-0 break-words">{option}</span>
                    </label>
                  ))}
                </div>
              ) : q.type === "true_false" ? (
                <div className="flex flex-wrap gap-6">
                  {(["true", "false"] as const).map((value) => (
                    <label key={value} className="flex min-h-11 items-center gap-3">
                      <input type="radio" name={name} className="size-5 accent-primary" checked={texts[0] === value} onChange={() => set(i, { choices: [], texts: [value] })} />
                      {value === "true" ? labels.trueLabel : labels.falseLabel}
                    </label>
                  ))}
                </div>
              ) : q.type === "matching" ? (
                <div className="space-y-2">
                  {q.left.map((left, j) => (
                    <div key={j} className="grid items-center gap-1 sm:grid-cols-2 sm:gap-4">
                      <label htmlFor={`${name}-${j}`} className="min-w-0 break-words">
                        {left}
                      </label>
                      <select id={`${name}-${j}`} className={fieldClass} value={choices[j] ?? -1} onChange={(e) => choose(q.left.map((_, k) => (k === j ? Number(e.target.value) : (choices[k] ?? -1))))}>
                        <option value={-1}>{t.notChosen}</option>
                        {q.right.map((right, k) => (
                          <option key={k} value={k}>
                            {right}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
              ) : q.type === "fill" ? (
                <div className="grid gap-2 sm:grid-cols-2">
                  {Array.from({ length: Number(q.gaps) }, (_, j) => (
                    <input key={j} className={fieldClass} aria-label={fmt(t.gap, { n: String(j + 1) })} placeholder={fmt(t.gap, { n: String(j + 1) })} autoComplete="off" maxLength={500} value={texts[j] ?? ""} onChange={(e) => write(j, Number(q.gaps), e.target.value)} />
                  ))}
                </div>
              ) : (
                <textarea className={`${fieldClass} h-auto min-h-28 py-2`} aria-label={labels.answer} maxLength={5000} value={texts[0] ?? ""} onChange={(e) => write(0, 1, e.target.value)} />
              )}
            </fieldset>
          </li>
        );
      })}
    </ol>
  );
}

/** Ответы глазами учителя: что ответил ученик, что верно и сколько насчитала автопроверка. */
export function QuizReview({ t, labels, questions, answers, auto }: { t: T; labels: Labels; questions: Question[]; answers: Answer[]; auto: (number | null)[] }) {
  return (
    <ol className="space-y-3" data-testid="quiz-review">
      {questions.map((q, i) => {
        const points = auto[i] ?? null;
        const given = answerLines(q, answers[i], labels);
        return (
          <li key={i} className={`space-y-1 border-l-2 pl-3 ${points === null ? "border-border" : points === q.points ? "border-success" : "border-warning"}`}>
            <p className="whitespace-pre-wrap break-words font-medium">
              {i + 1}. {q.text}
            </p>
            <p className="whitespace-pre-wrap break-words">
              <span className="text-muted-foreground">{labels.answer}:</span> {given || t.noAnswer}
            </p>
            {points === q.points ? null : keyLines(q, labels) ? (
              <p className="whitespace-pre-wrap break-words text-sm text-muted-foreground">
                {points === null ? t.sample : labels.colAnswer}: {keyLines(q, labels)}
              </p>
            ) : null}
            <p className="text-sm tabular-nums">{points === null ? t.manual : fmt(t.auto, { n: String(points), max: String(q.points) })}</p>
          </li>
        );
      })}
    </ol>
  );
}

const yesNo = (value: string | undefined, labels: Labels) => (value === "true" ? labels.trueLabel : value === "false" ? labels.falseLabel : "");

function answerLines(q: Question, a: Answer, labels: Labels): string {
  if (q.type === "single" || q.type === "multiple") return a.choices.map((c) => q.options[c]).join("; ");
  if (q.type === "true_false") return yesNo(a.texts[0], labels);
  if (q.type === "matching") {
    const right = rightColumn(q);
    return a.choices.some((c) => c >= 0) ? q.pairs.map((p, i) => `${p.left} — ${right[a.choices[i]] ?? "?"}`).join("; ") : "";
  }
  return a.texts.some((x) => x.trim()) ? a.texts.map((x) => x.trim() || "—").join("; ") : "";
}

function keyLines(q: Question, labels: Labels): string {
  if (q.type === "single" || q.type === "multiple") return q.correct.map((c) => q.options[c]).join("; ");
  if (q.type === "true_false") return yesNo(q.answer, labels);
  if (q.type === "matching") return q.pairs.map((p) => `${p.left} — ${p.right}`).join("; ");
  return q.answer;
}
