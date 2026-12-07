"use client";

import { ArrowDown, ArrowUp, Plus, Save, Trash2, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import type { Dictionary } from "@/i18n/dictionaries";
import type { Locale } from "@/i18n/config";
import { api } from "@/lib/api/browser";
import { fmt } from "@/lib/format";
import { definitionFromDraft, emptyQuestion, hasErrors, JEOPARDY_VALUES, QUIZ_LIMITS, validateDraft, type DraftError, type GameDraft, type QuestionDraft } from "@/lib/games";
import { StartRoom } from "./start-room";

type T = Dictionary["games"];

const LETTERS = ["A", "B", "C", "D", "E", "F"];
const fieldClass =
  "w-full rounded-sm border border-input bg-card px-3 py-2 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive md:text-sm";

type Saved = { id: string; version: number };

/**
 * Конструктор игры (части 6.2, 6.3): общие поля вопроса (текст, время, баллы) и поля своей игры — варианты викторины,
 * правда/ложь, верные написания пропуска, пары соответствий. Проверка — как на сервере; окончательную (в том числе личных
 * данных) делает API. Сохранение — с версией: правка из другой вкладки не перезаписывается молча.
 */
export function GameBuilder({ locale, t, initial, saved: initialSaved }: { locale: Locale; t: T; initial: GameDraft; saved: Saved | null }) {
  const router = useRouter();
  const b = t.builder;
  const [draft, setDraft] = useState<GameDraft>(initial);
  const [saved, setSaved] = useState<Saved | null>(initialSaved);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [showErrors, setShowErrors] = useState(false);
  const [message, setMessage] = useState<{ kind: "error" | "success"; text: string } | null>(null);
  const errors = validateDraft(draft);

  const update = (next: GameDraft) => {
    setDraft(next);
    setDirty(true);
    setMessage(null);
  };
  const setQuestion = (i: number, patch: Partial<QuestionDraft>) =>
    update({ ...draft, questions: draft.questions.map((q, j) => (j === i ? { ...q, ...patch } : q)) });
  const move = (i: number, by: number) => {
    const list = [...draft.questions];
    [list[i], list[i + by]] = [list[i + by], list[i]];
    update({ ...draft, questions: list });
  };

  /** Сохранить; true — сохранено (или нечего сохранять). */
  async function save(): Promise<boolean> {
    if (hasErrors(errors)) {
      setShowErrors(true);
      setMessage({ kind: "error", text: b.errors.fix });
      return false;
    }
    if (saved && !dirty) return true;
    setBusy(true);
    setMessage(null);
    const body = { title: draft.title.trim(), definition: definitionFromDraft(draft) };
    const response = saved
      ? await api("PUT", `/games/${saved.id}`, { ...body, version: saved.version })
      : await api("POST", "/games", { ...body, type: draft.type });
    setBusy(false);
    if (response.ok) {
      const game = (await response.json()) as Saved;
      const first = !saved;
      setSaved({ id: game.id, version: game.version });
      setDirty(false);
      setMessage({ kind: "success", text: b.saved });
      if (first) router.replace(`/${locale}/teacher/games/${game.id}`);
      return true;
    }
    const problem = (await response.json().catch(() => ({}))) as { code?: string; errors?: Record<string, string[]> };
    const personal = Object.values(problem.errors ?? {}).some((v) => v.includes("personal_data"));
    setMessage({
      kind: "error",
      text:
        response.status === 409 && problem.code === "game.limit_reached"
          ? b.errors.limit
          : response.status === 409
            ? b.errors.conflict
            : personal
              ? b.errors.personal
              : b.errors.failed,
    });
    return false;
  }

  const errorText = (list: DraftError[] | undefined) =>
    showErrors && list && list.length > 0 ? list.map((e) => b.errors[e]).join(" ") : null;

  return (
    <form
      className="space-y-6"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <div className="space-y-1">
        <label htmlFor="quiz-title" className="text-sm font-medium">
          {b.name}
        </label>
        <input
          id="quiz-title"
          className={`${fieldClass} h-10 text-lg font-semibold md:text-lg`}
          value={draft.title}
          maxLength={QUIZ_LIMITS.maxTitle}
          placeholder={b.namePlaceholder}
          aria-invalid={showErrors && errors.form.includes("title")}
          onChange={(e) => update({ ...draft, title: e.target.value })}
        />
        {showErrors && errors.form.includes("title") ? <p className="text-sm text-destructive">{b.errors.title}</p> : null}
        <p className="text-xs text-muted-foreground">{b.personalHint}</p>
      </div>

      <ol className="space-y-4">
        {draft.questions.map((q, i) => {
          const qErrors = errorText(errors.questions[i]);
          const textId = `q-${i}-text`;
          return (
            <li key={i} className={`space-y-3 border bg-card p-4 ${qErrors ? "border-destructive" : "border-border"}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-semibold">{fmt(b.question, { n: String(i + 1) })}</h2>
                <div className="flex gap-1">
                  <Button type="button" variant="ghost" size="icon-lg" disabled={i === 0} onClick={() => move(i, -1)} aria-label={b.moveUp} title={b.moveUp}>
                    <ArrowUp aria-hidden />
                  </Button>
                  <Button type="button" variant="ghost" size="icon-lg" disabled={i === draft.questions.length - 1} onClick={() => move(i, 1)} aria-label={b.moveDown} title={b.moveDown}>
                    <ArrowDown aria-hidden />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-lg"
                    disabled={draft.questions.length === 1}
                    onClick={() => update({ ...draft, questions: draft.questions.filter((_, j) => j !== i) })}
                    aria-label={b.removeQuestion}
                    title={b.removeQuestion}
                  >
                    <Trash2 aria-hidden />
                  </Button>
                </div>
              </div>
              <div className="space-y-1">
                <label htmlFor={textId} className="text-sm font-medium">
                  {({ truefalse: b.statement, gaps: b.sentence, quiz: b.questionText, jeopardy: b.questionText, wheel: b.questionText, quest: b.questIntro, flashcards: b.cardFront, wordguess: b.hint } as Partial<Record<GameDraft["type"], string>>)[draft.type] ?? b.task}
                </label>
                <textarea
                  id={textId}
                  rows={2}
                  className={fieldClass}
                  value={q.text}
                  maxLength={QUIZ_LIMITS.maxText}
                  placeholder={draft.type === "matching" ? b.taskPlaceholder : undefined}
                  aria-describedby={draft.type === "gaps" ? `${textId}-hint` : undefined}
                  onChange={(e) => setQuestion(i, { text: e.target.value })}
                />
                {draft.type === "gaps" ? (
                  <p id={`${textId}-hint`} className="text-xs text-muted-foreground">
                    {b.blankHint}
                  </p>
                ) : null}
              </div>
              {draft.type === "jeopardy" ? (
                <div className="space-y-1">
                  <label htmlFor={`${textId}-category`} className="text-sm font-medium">
                    {b.topic}
                  </label>
                  <input
                    id={`${textId}-category`}
                    className={`${fieldClass} h-10`}
                    value={q.category}
                    maxLength={50}
                    list="jeopardy-categories"
                    aria-describedby={`${textId}-category-hint`}
                    onChange={(e) => setQuestion(i, { category: e.target.value })}
                  />
                  <p id={`${textId}-category-hint`} className="text-xs text-muted-foreground">
                    {b.jeopardyHint}
                  </p>
                </div>
              ) : null}
              <QuestionFields type={draft.type} q={q} b={b} set={(patch) => setQuestion(i, patch)} />
              <div className="flex flex-wrap gap-4">
                <label className="space-y-1 text-sm font-medium">
                  <span className="block">{b.timeLimit}</span>
                  <select className={`${fieldClass} h-10 w-40`} value={q.timeLimit} onChange={(e) => setQuestion(i, { timeLimit: Number(e.target.value) })}>
                    {QUIZ_LIMITS.timeLimits.map((s) => (
                      <option key={s} value={s}>
                        {s === 0 ? b.noTimer : fmt(b.seconds, { n: String(s) })}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1 text-sm font-medium">
                  <span className="block">{draft.type === "jeopardy" ? b.value : b.points}</span>
                  <select className={`${fieldClass} h-10 w-32`} value={q.points} onChange={(e) => setQuestion(i, { points: Number(e.target.value) })}>
                    {(draft.type === "jeopardy" ? JEOPARDY_VALUES : QUIZ_LIMITS.points).map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              {qErrors ? (
                <p role="alert" className="text-sm text-destructive">
                  {qErrors}
                </p>
              ) : null}
            </li>
          );
        })}
      </ol>

      {draft.type === "jeopardy" ? (
        <datalist id="jeopardy-categories">
          {[...new Set(draft.questions.map((q) => q.category.trim()).filter(Boolean))].map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>
      ) : null}

      {draft.questions.length < QUIZ_LIMITS.maxQuestions ? (
        <Button type="button" variant="outline" onClick={() => update({ ...draft, questions: [...draft.questions, emptyQuestion(draft.type)] })}>
          <Plus aria-hidden />
          {b.addQuestion}
        </Button>
      ) : null}

      <div className="sticky bottom-0 flex flex-wrap items-start gap-3 border-t border-border bg-background/95 py-4">
        <Button type="submit" disabled={busy}>
          <Save aria-hidden />
          {busy ? b.saving : b.save}
        </Button>
        {saved ? <StartRoom gameId={saved.id} type={draft.type} locale={locale} t={t} beforeOpen={save} label={dirty ? b.startAfterSave : t.start} /> : null}
        <p role={message?.kind === "error" ? "alert" : "status"} className={`self-center text-sm ${message?.kind === "error" ? "text-destructive" : "text-muted-foreground"}`}>
          {message?.text}
        </p>
      </div>
    </form>
  );
}

type Fields = { q: QuestionDraft; b: T["builder"]; set: (patch: Partial<QuestionDraft>) => void };

/** Поля своей игры под общим текстом вопроса. */
function QuestionFields({ type, ...props }: Fields & { type: GameDraft["type"] }) {
  switch (type) {
    case "truefalse":
      return <TrueFalseFields {...props} />;
    case "gaps":
      return <GapsFields {...props} />;
    case "matching":
      return <MatchingFields {...props} />;
    case "sequence":
      return <SequenceFields {...props} />;
    case "flashcards":
      return <GapsFields {...props} />;
    case "memory":
      return <MatchingFields {...props} max={8} legend={props.b.memoryPairsLegend} />;
    case "wordguess":
      return <WordGuessFields {...props} />;
    case "crossword":
      return <CrosswordFields {...props} />;
    case "quest":
      return <QuestFields {...props} />;
    case "sorting":
      return <SortingFields {...props} />;
    default:
      return <QuizFields {...props} />;
  }
}

function QuizFields({ q, b, set }: Fields) {
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium">{b.multipleHint}</legend>
      {q.options.map((option, k) => {
        const letter = LETTERS[k];
        const checked = q.correct.includes(k);
        return (
          <div key={k} className="flex items-center gap-2">
            <label className="flex min-h-11 shrink-0 items-center gap-1.5 text-sm">
              <input
                type="checkbox"
                className="size-4 accent-primary"
                checked={checked}
                onChange={() => set({ correct: checked ? q.correct.filter((c) => c !== k) : [...q.correct, k].sort((x, y) => x - y) })}
              />
              <span className="sr-only">{fmt(b.option, { letter })}: </span>
              {b.correct}
            </label>
            <span aria-hidden className="w-5 shrink-0 text-center font-semibold text-muted-foreground">
              {letter}
            </span>
            <input
              className={`${fieldClass} h-10`}
              value={option}
              maxLength={QUIZ_LIMITS.maxOption}
              aria-label={fmt(b.option, { letter })}
              onChange={(e) => set({ options: q.options.map((o, j) => (j === k ? e.target.value : o)) })}
            />
            <Button
              type="button"
              variant="ghost"
              size="icon-lg"
              disabled={q.options.length <= QUIZ_LIMITS.minOptions}
              aria-label={fmt(b.removeOption, { letter })}
              title={fmt(b.removeOption, { letter })}
              onClick={() => set({ options: q.options.filter((_, j) => j !== k), correct: q.correct.filter((c) => c !== k).map((c) => (c > k ? c - 1 : c)) })}
            >
              <X aria-hidden />
            </Button>
          </div>
        );
      })}
      {q.options.length < QUIZ_LIMITS.maxOptions ? (
        <Button type="button" variant="outline" size="sm" onClick={() => set({ options: [...q.options, ""] })}>
          <Plus aria-hidden />
          {b.addOption}
        </Button>
      ) : null}
    </fieldset>
  );
}

function TrueFalseFields({ q, b, set }: Fields) {
  return (
    <fieldset className="flex flex-wrap gap-4">
      <legend className="sr-only">{b.statement}</legend>
      {([true, false] as const).map((value) => (
        <label key={String(value)} className="flex min-h-11 items-center gap-2 text-sm">
          <input type="radio" className="size-4 accent-primary" checked={q.answer === value} onChange={() => set({ answer: value })} />
          {value ? b.isTrue : b.isFalse}
        </label>
      ))}
    </fieldset>
  );
}

function GapsFields({ q, b, set }: Fields) {
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium">{b.acceptedAnswers}</legend>
      {q.answers.map((answer, k) => (
        <div key={k} className="flex items-center gap-2">
          <input
            className={`${fieldClass} h-10`}
            value={answer}
            maxLength={100}
            aria-label={fmt(b.answer, { n: String(k + 1) })}
            onChange={(e) => set({ answers: q.answers.map((a, j) => (j === k ? e.target.value : a)) })}
          />
          <Button
            type="button"
            variant="ghost"
            size="icon-lg"
            disabled={q.answers.length <= 1}
            aria-label={fmt(b.removeAnswer, { n: String(k + 1) })}
            title={fmt(b.removeAnswer, { n: String(k + 1) })}
            onClick={() => set({ answers: q.answers.filter((_, j) => j !== k) })}
          >
            <X aria-hidden />
          </Button>
        </div>
      ))}
      {q.answers.length < 5 ? (
        <Button type="button" variant="outline" size="sm" onClick={() => set({ answers: [...q.answers, ""] })}>
          <Plus aria-hidden />
          {b.addAnswer}
        </Button>
      ) : null}
    </fieldset>
  );
}

function MatchingFields({ q, b, set, max = 6, legend }: Fields & { max?: number; legend?: string }) {
  const setPair = (k: number, side: "left" | "right", value: string) => set({ pairs: q.pairs.map((p, j) => (j === k ? { ...p, [side]: value } : p)) });
  return (
    <fieldset className="space-y-2">
      <legend className={legend ? "text-sm font-medium" : "sr-only"}>{legend ?? b.task}</legend>
      {q.pairs.map((pair, k) => (
        <div key={k} className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
          <span className="w-16 shrink-0 text-sm text-muted-foreground">{fmt(b.pair, { n: String(k + 1) })}</span>
          <input
            className={`${fieldClass} h-10`}
            value={pair.left}
            maxLength={QUIZ_LIMITS.maxOption}
            aria-label={`${fmt(b.pair, { n: String(k + 1) })}: ${b.left}`}
            placeholder={b.left}
            onChange={(e) => setPair(k, "left", e.target.value)}
          />
          <span aria-hidden>—</span>
          <input
            className={`${fieldClass} h-10`}
            value={pair.right}
            maxLength={QUIZ_LIMITS.maxOption}
            aria-label={`${fmt(b.pair, { n: String(k + 1) })}: ${b.right}`}
            placeholder={b.right}
            onChange={(e) => setPair(k, "right", e.target.value)}
          />
          <Button
            type="button"
            variant="ghost"
            size="icon-lg"
            disabled={q.pairs.length <= 2}
            aria-label={fmt(b.removePair, { n: String(k + 1) })}
            title={fmt(b.removePair, { n: String(k + 1) })}
            onClick={() => set({ pairs: q.pairs.filter((_, j) => j !== k) })}
          >
            <X aria-hidden />
          </Button>
        </div>
      ))}
      {q.pairs.length < max ? (
        <Button type="button" variant="outline" size="sm" onClick={() => set({ pairs: [...q.pairs, { left: "", right: "" }] })}>
          <Plus aria-hidden />
          {b.addPair}
        </Button>
      ) : null}
    </fieldset>
  );
}

/** Список строк с добавлением и удалением: пункты последовательности и названия групп сортировки. */
function TextList({ values, min, max, maxLength, label, addLabel, removeLabel, onChange }: {
  values: string[];
  min: number;
  max: number;
  maxLength: number;
  label: (n: string) => string;
  addLabel: string;
  removeLabel: (n: string) => string;
  onChange: (values: string[]) => void;
}) {
  return (
    <>
      {values.map((value, k) => (
        <div key={k} className="flex items-center gap-2">
          <span aria-hidden className="w-6 shrink-0 text-center font-semibold text-muted-foreground">
            {k + 1}
          </span>
          <input className={`${fieldClass} h-10`} value={value} maxLength={maxLength} aria-label={label(String(k + 1))} onChange={(e) => onChange(values.map((v, j) => (j === k ? e.target.value : v)))} />
          <Button type="button" variant="ghost" size="icon-lg" disabled={values.length <= min} aria-label={removeLabel(String(k + 1))} title={removeLabel(String(k + 1))} onClick={() => onChange(values.filter((_, j) => j !== k))}>
            <X aria-hidden />
          </Button>
        </div>
      ))}
      {values.length < max ? (
        <Button type="button" variant="outline" size="sm" onClick={() => onChange([...values, ""])}>
          <Plus aria-hidden />
          {addLabel}
        </Button>
      ) : null}
    </>
  );
}

function SequenceFields({ q, b, set }: Fields) {
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium">{b.itemsLegend}</legend>
      <TextList
        values={q.items}
        min={3}
        max={8}
        maxLength={QUIZ_LIMITS.maxOption}
        label={(n) => fmt(b.item, { n })}
        addLabel={b.addItem}
        removeLabel={(n) => fmt(b.removeItem, { n })}
        onChange={(items) => set({ items })}
      />
    </fieldset>
  );
}

function SortingFields({ q, b, set }: Fields) {
  const removeCategory = (categories: string[]) => {
    // Убранная группа: её пункты переходят в первую, номера следующих групп сдвигаются.
    const removed = q.categories.findIndex((c, i) => categories[i] !== c);
    set({ categories, sortItems: q.sortItems.map((i) => ({ ...i, category: i.category === removed ? 0 : i.category > removed ? i.category - 1 : i.category })) });
  };
  return (
    <div className="space-y-4">
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">{b.categoriesLegend}</legend>
        <TextList
          values={q.categories}
          min={2}
          max={4}
          maxLength={100}
          label={(n) => fmt(b.category, { n })}
          addLabel={b.addCategory}
          removeLabel={(n) => fmt(b.removeCategory, { n })}
          onChange={(categories) => (categories.length < q.categories.length ? removeCategory(categories) : set({ categories }))}
        />
      </fieldset>
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">{b.sortItemsLegend}</legend>
        {q.sortItems.map((item, k) => (
          <div key={k} className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
            <input
              className={`${fieldClass} h-10`}
              value={item.text}
              maxLength={QUIZ_LIMITS.maxOption}
              aria-label={fmt(b.item, { n: String(k + 1) })}
              onChange={(e) => set({ sortItems: q.sortItems.map((i, j) => (j === k ? { ...i, text: e.target.value } : i)) })}
            />
            <select
              className={`${fieldClass} h-10 sm:w-48`}
              aria-label={fmt(b.itemGroup, { n: String(k + 1) })}
              value={item.category}
              onChange={(e) => set({ sortItems: q.sortItems.map((i, j) => (j === k ? { ...i, category: Number(e.target.value) } : i)) })}
            >
              {q.categories.map((c, j) => (
                <option key={j} value={j}>
                  {c || fmt(b.category, { n: String(j + 1) })}
                </option>
              ))}
            </select>
            <Button
              type="button"
              variant="ghost"
              size="icon-lg"
              disabled={q.sortItems.length <= 2}
              aria-label={fmt(b.removeItem, { n: String(k + 1) })}
              title={fmt(b.removeItem, { n: String(k + 1) })}
              onClick={() => set({ sortItems: q.sortItems.filter((_, j) => j !== k) })}
            >
              <X aria-hidden />
            </Button>
          </div>
        ))}
        {q.sortItems.length < 12 ? (
          <Button type="button" variant="outline" size="sm" onClick={() => set({ sortItems: [...q.sortItems, { text: "", category: 0 }] })}>
            <Plus aria-hidden />
            {b.addItem}
          </Button>
        ) : null}
      </fieldset>
    </div>
  );
}

function WordGuessFields({ q, b, set }: Fields) {
  return (
    <div className="flex flex-wrap gap-4">
      <label className="min-w-0 flex-1 space-y-1 text-sm font-medium">
        <span className="block">{b.word}</span>
        <input className={`${fieldClass} h-10`} value={q.word} maxLength={30} autoComplete="off" onChange={(e) => set({ word: e.target.value })} />
        <span className="block text-xs font-normal text-muted-foreground">{b.wordHint}</span>
      </label>
      <label className="space-y-1 text-sm font-medium">
        <span className="block">{b.maxMistakes}</span>
        <select className={`${fieldClass} h-10 w-28`} value={q.maxMistakes} onChange={(e) => set({ maxMistakes: Number(e.target.value) })}>
          {[3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}

function QuestFields({ q, b, set }: Fields) {
  const setStation = (k: number, patch: Partial<QuestionDraft["stations"][number]>) => set({ stations: q.stations.map((s, j) => (j === k ? { ...s, ...patch } : s)) });
  return (
    <fieldset className="space-y-3">
      <legend className="text-sm font-medium">{b.stationsLegend}</legend>
      {q.stations.map((s, k) => {
        const n = String(k + 1);
        return (
          <div key={k} className="space-y-2 border-l-2 border-primary/40 pl-3">
            <div className="flex items-start gap-2">
              <textarea rows={2} className={fieldClass} value={s.task} maxLength={QUIZ_LIMITS.maxText} aria-label={fmt(b.stationTask, { n })} placeholder={fmt(b.stationTask, { n })} onChange={(e) => setStation(k, { task: e.target.value })} />
              <Button type="button" variant="ghost" size="icon-lg" disabled={q.stations.length <= 2} aria-label={fmt(b.removeStation, { n })} title={fmt(b.removeStation, { n })} onClick={() => set({ stations: q.stations.filter((_, j) => j !== k) })}>
                <X aria-hidden />
              </Button>
            </div>
            <input className={`${fieldClass} h-10`} value={s.answers} maxLength={520} autoComplete="off" aria-label={fmt(b.stationAnswers, { n })} placeholder={fmt(b.stationAnswers, { n })} onChange={(e) => setStation(k, { answers: e.target.value })} />
            <input className={`${fieldClass} h-10`} value={s.hint} maxLength={200} aria-label={fmt(b.stationHint, { n })} placeholder={fmt(b.stationHint, { n })} onChange={(e) => setStation(k, { hint: e.target.value })} />
          </div>
        );
      })}
      {q.stations.length < 10 ? (
        <Button type="button" variant="outline" size="sm" onClick={() => set({ stations: [...q.stations, { task: "", answers: "", hint: "" }] })}>
          <Plus aria-hidden />
          {b.addStation}
        </Button>
      ) : null}
    </fieldset>
  );
}

function CrosswordFields({ q, b, set }: Fields) {
  const setWord = (k: number, patch: Partial<{ word: string; clue: string }>) => set({ clueWords: q.clueWords.map((w, j) => (j === k ? { ...w, ...patch } : w)) });
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium">{b.crosswordLegend}</legend>
      {q.clueWords.map((w, k) => (
        <div key={k} className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
          <input className={`${fieldClass} h-10 sm:w-48`} value={w.word} maxLength={15} autoComplete="off" aria-label={fmt(b.wordN, { n: String(k + 1) })} placeholder={fmt(b.wordN, { n: String(k + 1) })} onChange={(e) => setWord(k, { word: e.target.value })} />
          <input className={`${fieldClass} h-10`} value={w.clue} maxLength={200} aria-label={fmt(b.clueN, { n: String(k + 1) })} placeholder={fmt(b.clueN, { n: String(k + 1) })} onChange={(e) => setWord(k, { clue: e.target.value })} />
          <Button type="button" variant="ghost" size="icon-lg" disabled={q.clueWords.length <= 2} aria-label={fmt(b.removeWord, { n: String(k + 1) })} title={fmt(b.removeWord, { n: String(k + 1) })} onClick={() => set({ clueWords: q.clueWords.filter((_, j) => j !== k) })}>
            <X aria-hidden />
          </Button>
        </div>
      ))}
      {q.clueWords.length < 15 ? (
        <Button type="button" variant="outline" size="sm" onClick={() => set({ clueWords: [...q.clueWords, { word: "", clue: "" }] })}>
          <Plus aria-hidden />
          {b.addWord}
        </Button>
      ) : null}
    </fieldset>
  );
}
