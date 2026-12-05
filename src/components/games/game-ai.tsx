"use client";

import { Coins, LoaderCircle, PencilRuler, Sparkles } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Field, TextInput } from "@/components/auth/form-parts";
import { StatePanel } from "@/components/state-panel";
import { Button } from "@/components/ui/button";
import { intlLocale, type Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { api, fieldErrors, readProblem, type Credits, type Generation } from "@/lib/api/browser";
import { fmt, formatDateTime } from "@/lib/format";
import { GAME_TYPES, type GameType } from "@/lib/games";
import { kspErrorKey } from "@/lib/ksp";

type T = Dictionary["games"];
type Shared = Dictionary["quiz"];
type ErrorKey = keyof Shared["errors"];
const POLL_MS = 1500;
const fieldClass =
  "w-full min-w-0 rounded-sm border border-input bg-card px-3 py-2 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:bg-input/30";

const newKey = () => crypto.randomUUID().replaceAll("-", "");

type Form = { type: GameType; subject: string; grade: string; topic: string; count: string; notes: string; language: Locale };

/** Проверка формы до запуска: окончательно проверяет сервер (ADR-0080). */
export function validateGameAiForm(form: Form): Record<string, string> {
  const errors: Record<string, string> = {};
  if (form.subject.trim() === "") errors.subject = "required";
  if (form.grade.trim() === "") errors.grade = "required";
  if (form.topic.trim() === "") errors.topic = "required";
  const count = Number(form.count);
  if (!Number.isInteger(count) || count < 1 || count > 20) errors.questionCount = "out_of_range";
  return errors;
}

/**
 * Игра от AI (ADR-0080): форма → генерация за кредиты → игра сохраняется обычной игрой и открывается в конструкторе,
 * где учитель её проверяет и правит.
 */
export function GameAi({ t, shared, locale, initialCredits, initialType }: { t: T; shared: Shared; locale: Locale; initialCredits: Credits; initialType: GameType }) {
  const a = t.ai;
  const router = useRouter();
  const [form, setForm] = useState<Form>({ type: initialType, subject: "", grade: "", topic: "", count: "8", notes: "", language: locale });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<ErrorKey | null>(null);
  const [credits, setCredits] = useState(initialCredits);
  const [generation, setGeneration] = useState<Generation | null>(null);
  const [busy, setBusy] = useState(false);
  const [opening, setOpening] = useState(false);
  const keyRef = useRef(newKey());

  const price = Number(credits.prices.find((p) => p.tool === "game")?.credits ?? 0);
  const balance = Number(credits.balance);
  const running = generation?.status === "Pending" || generation?.status === "Running";
  const game = generation?.status === "Succeeded" ? (generation.game ?? null) : null;

  const update = (patch: Partial<Form>) => {
    setForm((current) => ({ ...current, ...patch }));
    keyRef.current = newKey(); // другая форма — другая попытка
  };
  const set = (key: "subject" | "grade" | "topic" | "count" | "notes") => (e: { target: { value: string } }) => update({ [key]: e.target.value } as Partial<Form>);

  async function refreshCredits() {
    const response = await api("GET", "/credits");
    if (response.ok) setCredits((await response.json()) as Credits);
  }

  useEffect(() => {
    if (!generation || !running) return;
    const timer = setTimeout(async () => {
      const response = await api("GET", `/generations/${generation.id}`);
      if (!response.ok) return;
      const next = (await response.json()) as Generation;
      setGeneration(next);
      if (next.status !== "Pending" && next.status !== "Running") {
        setBusy(false);
        if (next.status === "Failed") setError(kspErrorKey(next.errorCode) as ErrorKey);
        await refreshCredits();
      }
    }, POLL_MS);
    return () => clearTimeout(timer);
  }, [generation, running]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const local = validateGameAiForm(form);
    setErrors(local);
    setError(null);
    if (Object.keys(local).length > 0) return;

    setBusy(true);
    const response = await api(
      "POST",
      "/generators/game",
      {
        type: form.type,
        subject: form.subject.trim(),
        grade: form.grade.trim(),
        topic: form.topic.trim(),
        questionCount: Number(form.count),
        notes: form.notes.trim() || null,
        language: form.language,
      },
      { "Idempotency-Key": keyRef.current },
    );
    if (response.ok) {
      const created = (await response.json()) as Generation;
      setGeneration(created);
      keyRef.current = newKey();
      if (created.status === "Failed") {
        setBusy(false);
        setError(kspErrorKey(created.errorCode) as ErrorKey);
      }
      await refreshCredits();
      return;
    }

    const problem = await readProblem(response);
    setErrors(fieldErrors(problem));
    setError(problem.errors ? null : (kspErrorKey(problem.code, problem.status) as ErrorKey));
    setBusy(false);
  }

  /** Игра сохраняется как обычная (проверяет сервер) и открывается в конструкторе. */
  async function open() {
    if (!game) return;
    setOpening(true);
    const response = await api("POST", "/games", { title: game.title.slice(0, 200), type: game.type, definition: game.definition });
    if (response.ok) {
      router.push(`/${locale}/teacher/games/${((await response.json()) as { id: string }).id}`);
      return;
    }
    setOpening(false);
    setError("unknown");
  }

  async function cancel() {
    if (!generation) return;
    const response = await api("POST", `/generations/${generation.id}/cancel`);
    if (response.ok) setGeneration((await response.json()) as Generation);
  }

  const fieldMessage = (code?: string) => (code ? ((shared.errors as Record<string, string>)[code] ?? shared.errors.unknown) : undefined);
  const questionCount = game ? ((game.definition as { questions?: unknown[] } | null)?.questions?.length ?? 0) : 0;

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,24rem)_minmax(0,1fr)]">
      <div className="space-y-4">
        <div className="space-y-1 border border-border bg-card p-4 text-sm" data-testid="credits">
          <p className="flex items-center gap-2 text-base font-semibold">
            <Coins aria-hidden className="size-4" />
            {fmt(shared.balance, { balance: String(balance) })}
          </p>
          <p>{fmt(a.price, { price: String(price) })}</p>
          <p className="text-muted-foreground">{fmt(shared.cycleEnd, { date: formatDateTime(credits.cycleEnd, intlLocale[locale]) })}</p>
          {credits.testValues ? <p className="text-muted-foreground">{shared.testValues}</p> : null}
        </div>

        <form onSubmit={submit} noValidate className="space-y-4">
          <Field label={a.type} error={fieldMessage(errors.type)}>
            {(p) => (
              <select {...p} name="type" className={`${fieldClass} h-10 py-0`} value={form.type} onChange={(e) => update({ type: e.target.value as GameType })}>
                {GAME_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {t.types[type]}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field label={shared.subject} error={fieldMessage(errors.subject)}>
            {(p) => <TextInput {...p} name="subject" value={form.subject} onChange={set("subject")} maxLength={200} />}
          </Field>
          <div className="grid grid-cols-2 items-end gap-3">
            <Field label={shared.grade} error={fieldMessage(errors.grade)}>
              {(p) => <TextInput {...p} name="grade" value={form.grade} onChange={set("grade")} maxLength={40} />}
            </Field>
            <Field label={a.count} error={fieldMessage(errors.questionCount)}>
              {(p) => <TextInput {...p} name="questionCount" type="number" inputMode="numeric" min={1} max={20} value={form.count} onChange={set("count")} />}
            </Field>
          </div>
          {form.type === "quest" || form.type === "crossword" ? <p className="text-sm text-muted-foreground">{a.countHint}</p> : null}
          <Field label={shared.topic} error={fieldMessage(errors.topic)}>
            {(p) => <textarea {...p} name="topic" rows={2} maxLength={500} className={fieldClass} value={form.topic} onChange={set("topic")} />}
          </Field>
          <Field label={shared.notes} hint={shared.notesHint} error={fieldMessage(errors.notes)}>
            {(p) => <textarea {...p} name="notes" rows={2} maxLength={1000} className={fieldClass} value={form.notes} onChange={set("notes")} />}
          </Field>
          <Field label={shared.language}>
            {(p) => (
              <select {...p} name="language" className={`${fieldClass} h-10 py-0`} value={form.language} onChange={(e) => update({ language: e.target.value as Locale })}>
                <option value="kk">Қазақша</option>
                <option value="ru">Русский</option>
                <option value="en">English</option>
              </select>
            )}
          </Field>
          {error ? <StatePanel variant="error" title={shared.errors[error] ?? shared.errors.unknown} /> : null}
          <Button type="submit" className="h-10 w-full" disabled={busy || running || balance < price}>
            {busy || running ? <LoaderCircle aria-hidden className="animate-spin motion-reduce:animate-none" /> : <Sparkles aria-hidden />}
            {busy || running ? shared.generating : a.submit}
          </Button>
          {balance < price ? <p className="text-sm text-destructive">{shared.errors.insufficient}</p> : null}
        </form>
      </div>

      <div aria-live="polite" className="min-w-0 space-y-4">
        {running ? (
          <div className="flex flex-wrap items-center justify-between gap-3 border border-border bg-card p-4">
            <p className="flex items-center gap-2">
              <LoaderCircle aria-hidden className="size-5 animate-spin motion-reduce:animate-none" />
              {shared.generating}
            </p>
            <Button variant="outline" onClick={cancel}>
              {shared.cancel}
            </Button>
          </div>
        ) : null}
        {generation?.status === "Cancelled" ? <StatePanel variant="success" title={shared.cancelled} /> : null}
        {game ? (
          <div className="space-y-4 border border-border bg-card p-5">
            {generation?.mock ? <StatePanel variant="offline" title={shared.mock} /> : null}
            <h2 className="text-xl font-semibold">{game.title}</h2>
            <p className="text-sm text-muted-foreground">
              {t.types[game.type as GameType] ?? game.type} · {fmt(t.questionsCount, { n: String(questionCount) })}
            </p>
            {game.warnings.length > 0 ? (
              <StatePanel variant="offline" title={shared.warnings}>
                <ul className="list-disc pl-5">
                  {game.warnings.map((w, i) => (
                    <li key={i}>{w}</li>
                  ))}
                </ul>
              </StatePanel>
            ) : null}
            <p className="text-sm">{a.review}</p>
            <Button onClick={open} disabled={opening}>
              {opening ? <LoaderCircle aria-hidden className="animate-spin motion-reduce:animate-none" /> : <PencilRuler aria-hidden />}
              {opening ? shared.saving : a.open}
            </Button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
