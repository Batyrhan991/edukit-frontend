"use client";

import { BookOpen, Coins, FileText, LoaderCircle, Save } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Field, TextInput } from "@/components/auth/form-parts";
import { StatePanel } from "@/components/state-panel";
import { Button } from "@/components/ui/button";
import { intlLocale, type Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { api, fieldErrors, readProblem, type Credits, type Generation } from "@/lib/api/browser";
import { fmt, formatDateTime } from "@/lib/format";
import { kspErrorKey } from "@/lib/ksp";
import {
  LECTURE_FORMATS,
  LECTURE_LENGTHS,
  lectureDoc,
  paragraphsOf,
  validateLectureForm,
  type LectureDocLabels,
  type LectureDocument,
  type LectureForm as Form,
} from "@/lib/lecture";

type TQ = Dictionary["quiz"];
type TL = Dictionary["lecture"];
type ErrorKey = keyof TL["errors"];
const POLL_MS = 1500;
const fieldClass =
  "w-full min-w-0 rounded-sm border border-input bg-transparent px-2.5 py-2 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:bg-input/30";

function newKey(): string {
  return crypto.randomUUID().replaceAll("-", "");
}

export function LectureGenerator({
  tq,
  tl,
  locale,
  initialCredits,
  docLabels,
}: {
  tq: TQ;
  tl: TL;
  locale: Locale;
  initialCredits: Credits;
  docLabels: Record<Locale, LectureDocLabels>;
}) {
  const [form, setForm] = useState<Form>({ subject: "", grade: "", topic: "", format: "notes", length: "medium", notes: "", language: locale });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<ErrorKey | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [credits, setCredits] = useState(initialCredits);
  const [generation, setGeneration] = useState<Generation | null>(null);
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<string | null>(null);
  const keyRef = useRef<string>(newKey());

  const price = Number(credits.prices.find((p) => p.tool === "lecture")?.credits ?? 0);
  const balance = Number(credits.balance);
  const reserved = Number(credits.reserved);
  const running = generation?.status === "Pending" || generation?.status === "Running";

  const update = (patch: Partial<Form>) => {
    setForm((current) => ({ ...current, ...patch }));
    keyRef.current = newKey(); // другая форма — другая попытка
  };
  const set = (key: "subject" | "grade" | "topic" | "notes") => (e: { target: { value: string } }) => update({ [key]: e.target.value } as Partial<Form>);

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
        if (next.status === "Cancelled") setNotice(tq.cancelled);
        await refreshCredits();
      }
    }, POLL_MS);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [generation, running]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const local = validateLectureForm(form);
    setErrors(local);
    setError(null);
    setNotice(null);
    setSaved(null);
    if (Object.keys(local).length > 0) return;

    setBusy(true);
    const response = await api(
      "POST",
      "/generators/lecture",
      {
        subject: form.subject.trim(),
        grade: form.grade.trim(),
        topic: form.topic.trim(),
        format: form.format,
        length: form.length,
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

  /** Один документ вида «lecture»; подписи — на языке конспекта. */
  async function save() {
    const lc = generation?.lecture;
    if (!lc || !generation) return;
    setSaving(true);
    const language = (generation.language as Locale) in docLabels ? (generation.language as Locale) : locale;
    const labels = docLabels[language];
    const response = await api("POST", "/documents", { title: lc.title.slice(0, 200), kind: "lecture", content: lectureDoc(lc, labels), sourceGenerationId: generation.id });
    setSaving(false);
    if (response.ok) setSaved(((await response.json()) as { id: string }).id);
    else setError("unknown");
  }

  async function cancel() {
    if (!generation) return;
    const response = await api("POST", `/generations/${generation.id}/cancel`);
    if (response.ok) setGeneration((await response.json()) as Generation);
  }

  const fieldMessage = (code?: string) => (code ? ((tl.errors as Record<string, string>)[code] ?? tl.errors.unknown) : undefined);
  const lc = generation?.status === "Succeeded" ? (generation.lecture ?? null) : null;

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
      <div className="space-y-4">
        <div className="space-y-1 border border-border bg-card p-4 text-sm" data-testid="credits">
          <p className="flex items-center gap-2 text-base font-semibold">
            <Coins aria-hidden className="size-4" />
            {fmt(tq.balance, { balance: String(balance) })}
          </p>
          <p>{fmt(tl.price, { price: String(price) })}</p>
          {reserved > 0 ? <p>{fmt(tq.reserved, { reserved: String(reserved) })}</p> : null}
          <p className="text-muted-foreground">{fmt(tq.cycleEnd, { date: formatDateTime(credits.cycleEnd, intlLocale[locale]) })}</p>
          {credits.testValues ? <p className="text-muted-foreground">{tq.testValues}</p> : null}
        </div>

        <form onSubmit={submit} noValidate className="space-y-4">
          <Field label={tq.subject} error={fieldMessage(errors.subject)}>
            {(a) => <TextInput {...a} name="subject" value={form.subject} onChange={set("subject")} maxLength={200} />}
          </Field>
          <Field label={tq.grade} error={fieldMessage(errors.grade)}>
            {(a) => <TextInput {...a} name="grade" value={form.grade} onChange={set("grade")} maxLength={40} />}
          </Field>
          <Field label={tq.topic} error={fieldMessage(errors.topic)}>
            {(a) => <textarea {...a} name="topic" rows={2} maxLength={500} className={fieldClass} value={form.topic} onChange={set("topic")} />}
          </Field>
          <div className="grid grid-cols-2 items-end gap-3">
            <Field label={tl.format} error={fieldMessage(errors.format)}>
              {(a) => (
                <select {...a} name="format" className={`${fieldClass} h-10 py-0`} value={form.format} onChange={(e) => update({ format: e.target.value as Form["format"] })}>
                  {LECTURE_FORMATS.map((f) => (
                    <option key={f} value={f}>
                      {tl.formats[f]}
                    </option>
                  ))}
                </select>
              )}
            </Field>
            <Field label={tl.length} error={fieldMessage(errors.length)}>
              {(a) => (
                <select {...a} name="length" className={`${fieldClass} h-10 py-0`} value={form.length} onChange={(e) => update({ length: e.target.value as Form["length"] })}>
                  {LECTURE_LENGTHS.map((v) => (
                    <option key={v} value={v}>
                      {tl.lengths[v]}
                    </option>
                  ))}
                </select>
              )}
            </Field>
          </div>
          <Field label={tq.notes} hint={tl.notesHint} error={fieldMessage(errors.notes)}>
            {(a) => <textarea {...a} name="notes" rows={2} maxLength={1000} className={fieldClass} value={form.notes} onChange={set("notes")} />}
          </Field>
          <Field label={tq.language}>
            {(a) => (
              <select {...a} name="language" className={`${fieldClass} h-10 py-0`} value={form.language} onChange={(e) => update({ language: e.target.value as Locale })}>
                <option value="kk">Қазақша</option>
                <option value="ru">Русский</option>
                <option value="en">English</option>
              </select>
            )}
          </Field>
          {error ? <StatePanel variant="error" title={tl.errors[error] ?? tl.errors.unknown} /> : null}
          {notice ? <StatePanel variant="success" title={notice} /> : null}
          <Button type="submit" className="h-10 w-full" disabled={busy || running || balance < price}>
            {busy || running ? <LoaderCircle aria-hidden className="animate-spin motion-reduce:animate-none" /> : <BookOpen aria-hidden />}
            {busy || running ? tl.generating : tl.submit}
          </Button>
          {balance < price ? <p className="text-sm text-destructive">{tl.errors.insufficient}</p> : null}
        </form>
      </div>

      <div aria-live="polite" className="min-w-0">
        {running ? (
          <div className="flex flex-wrap items-center justify-between gap-3 border border-border bg-card p-4">
            <p className="flex items-center gap-2">
              <LoaderCircle aria-hidden className="size-5 animate-spin motion-reduce:animate-none" />
              {tl.generating}
            </p>
            <Button variant="outline" onClick={cancel}>
              {tq.cancel}
            </Button>
          </div>
        ) : null}
        {lc ? (
          <div className="space-y-4">
            {generation?.mock ? <StatePanel variant="offline" title={tl.mock} /> : null}
            {lc.warnings.length > 0 ? (
              <StatePanel variant="offline" title={tq.warnings}>
                <ul className="list-disc pl-5">
                  {lc.warnings.map((w, i) => (
                    <li key={i}>{w}</li>
                  ))}
                </ul>
              </StatePanel>
            ) : null}
            {saved ? (
              <div className="flex flex-wrap items-center gap-2 border border-success bg-card p-3" role="status">
                <span className="mr-2 text-sm">{tl.saved}</span>
                <Button asChild variant="secondary">
                  <Link href={`/${locale}/teacher/documents/${saved}`}>
                    <FileText aria-hidden />
                    {tl.open}
                  </Link>
                </Button>
              </div>
            ) : (
              <Button onClick={save} disabled={saving}>
                {saving ? <LoaderCircle aria-hidden className="animate-spin motion-reduce:animate-none" /> : <Save aria-hidden />}
                {saving ? tq.saving : tq.save}
              </Button>
            )}
            <LectureView tq={tq} tl={tl} lc={lc} />
          </div>
        ) : null}
      </div>
    </div>
  );
}

/** Конспект на экране: план, разделы с главными мыслями, словарь, вопросы. Текст AI — только как текст. */
function LectureView({ tq, tl, lc }: { tq: TQ; tl: TL; lc: LectureDocument }) {
  return (
    <article className="space-y-6" data-testid="lecture-document">
      <header className="space-y-2 border-b border-border pb-4">
        <h2 className="text-2xl font-bold tracking-tight">{lc.title}</h2>
        <p className="text-sm text-muted-foreground">
          {lc.subject} · {lc.grade} · {lc.topic}
        </p>
      </header>
      {lc.learningObjectives.length > 0 ? (
        <section className="space-y-1 text-sm">
          <h3 className="font-semibold">{tq.learningObjectives}</h3>
          <ul className="list-disc pl-5">
            {lc.learningObjectives.map((o) => (
              <li key={o.code}>
                <span className="font-medium">{o.code}</span> {o.text}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <section className="border border-border bg-card p-4" data-testid="lecture-plan">
        <h3 className="font-semibold">{tl.plan}</h3>
        <ol className="mt-2 list-decimal space-y-1 pl-5">
          {lc.plan.map((item, i) => (
            <li key={i}>{item}</li>
          ))}
        </ol>
      </section>
      {lc.sections.map((s, i) => (
        <section key={i} className="space-y-3" data-testid="lecture-section">
          <h3 className="text-lg font-semibold">
            {i + 1}. {s.heading}
          </h3>
          {paragraphsOf(s.text).map((p, j) => (
            <p key={j} className="max-w-prose">
              {p}
            </p>
          ))}
          {s.keyPoints.length > 0 ? (
            <div className="border-l-4 border-primary pl-3">
              <p className="text-sm font-semibold">{tl.keyPoints}</p>
              <ul className="list-disc pl-5 text-sm">
                {s.keyPoints.map((k, j) => (
                  <li key={j}>{k}</li>
                ))}
              </ul>
            </div>
          ) : null}
        </section>
      ))}
      {lc.glossary.length > 0 ? (
        <section className="space-y-2" data-testid="lecture-glossary">
          <h3 className="text-lg font-semibold">{tl.glossary}</h3>
          <dl className="grid gap-x-4 gap-y-2 sm:grid-cols-[minmax(0,12rem)_minmax(0,1fr)]">
            {lc.glossary.map((g, i) => (
              <div key={i} className="contents">
                <dt className="font-medium">{g.term}</dt>
                <dd className="text-muted-foreground">{g.definition}</dd>
              </div>
            ))}
          </dl>
        </section>
      ) : null}
      {lc.questions.length > 0 ? (
        <section className="space-y-2">
          <h3 className="text-lg font-semibold">{tl.questions}</h3>
          <ol className="list-decimal space-y-1 pl-5">
            {lc.questions.map((q, i) => (
              <li key={i}>{q}</li>
            ))}
          </ol>
        </section>
      ) : null}
      {lc.sources.length > 0 ? (
        <section className="text-sm text-muted-foreground">
          <h3 className="font-medium">{tq.sources}</h3>
          <ul className="list-disc pl-5">
            {lc.sources.map((s) => (
              <li key={s.id}>{s.title}</li>
            ))}
          </ul>
        </section>
      ) : null}
    </article>
  );
}
