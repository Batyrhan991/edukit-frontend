"use client";

import { Coins, Eye, EyeOff, FileCheck2, FileText, FlaskConical, LoaderCircle, Save } from "lucide-react";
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
  LAB_KINDS,
  labKeyDoc,
  labStudentDoc,
  stepsTitle,
  totalPoints,
  validateLabForm,
  type LabDocLabels,
  type LabDocument,
  type LabForm as Form,
} from "@/lib/lab";
import { paragraphsOf } from "@/lib/lecture";

type TQ = Dictionary["quiz"];
type TL = Dictionary["lab"];
type ErrorKey = keyof TL["errors"];
const POLL_MS = 1500;
const fieldClass =
  "w-full min-w-0 rounded-sm border border-input bg-transparent px-2.5 py-2 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:bg-input/30";

function newKey(): string {
  return crypto.randomUUID().replaceAll("-", "");
}

export function LabGenerator({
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
  docLabels: Record<Locale, LabDocLabels>;
}) {
  const [form, setForm] = useState<Form>({ subject: "", grade: "", topic: "", kind: "lab", notes: "", language: locale });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<ErrorKey | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [credits, setCredits] = useState(initialCredits);
  const [generation, setGeneration] = useState<Generation | null>(null);
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<{ student: string; key: string } | null>(null);
  const keyRef = useRef<string>(newKey());

  const price = Number(credits.prices.find((p) => p.tool === "lab")?.credits ?? 0);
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
    const local = validateLabForm(form);
    setErrors(local);
    setError(null);
    setNotice(null);
    setSaved(null);
    if (Object.keys(local).length > 0) return;

    setBusy(true);
    const response = await api(
      "POST",
      "/generators/lab",
      {
        subject: form.subject.trim(),
        grade: form.grade.trim(),
        topic: form.topic.trim(),
        kind: form.kind,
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

  /** Два документа вида «lab»: бланк для учеников и ключ для учителя; подписи — на языке работы. */
  async function save() {
    const lab = generation?.lab;
    if (!lab || !generation) return;
    setSaving(true);
    const language = (generation.language as Locale) in docLabels ? (generation.language as Locale) : locale;
    const labels = docLabels[language];
    const create = async (title: string, content: unknown) => {
      const response = await api("POST", "/documents", { title: title.slice(0, 200), kind: "lab", content, sourceGenerationId: generation.id });
      return response.ok ? ((await response.json()) as { id: string }).id : null;
    };
    const student = await create(lab.title, labStudentDoc(lab, labels));
    const key = student ? await create(fmt(labels.lab.keyDoc, { title: lab.title }), labKeyDoc(lab, labels)) : null;
    setSaving(false);
    if (student && key) setSaved({ student, key });
    else setError("unknown");
  }

  async function cancel() {
    if (!generation) return;
    const response = await api("POST", `/generations/${generation.id}/cancel`);
    if (response.ok) setGeneration((await response.json()) as Generation);
  }

  const fieldMessage = (code?: string) => (code ? ((tl.errors as Record<string, string>)[code] ?? tl.errors.unknown) : undefined);
  const lab = generation?.status === "Succeeded" ? (generation.lab ?? null) : null;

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
          <Field label={tl.kind} error={fieldMessage(errors.kind)}>
            {(a) => (
              <select {...a} name="kind" className={`${fieldClass} h-10 py-0`} value={form.kind} onChange={(e) => update({ kind: e.target.value as Form["kind"] })}>
                {LAB_KINDS.map((k) => (
                  <option key={k} value={k}>
                    {tl.kinds[k]}
                  </option>
                ))}
              </select>
            )}
          </Field>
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
            {busy || running ? <LoaderCircle aria-hidden className="animate-spin motion-reduce:animate-none" /> : <FlaskConical aria-hidden />}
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
        {lab ? (
          <div className="space-y-4">
            {generation?.mock ? <StatePanel variant="offline" title={tl.mock} /> : null}
            {lab.warnings.length > 0 ? (
              <StatePanel variant="offline" title={tq.warnings}>
                <ul className="list-disc pl-5">
                  {lab.warnings.map((w, i) => (
                    <li key={i}>{w}</li>
                  ))}
                </ul>
              </StatePanel>
            ) : null}
            {saved ? (
              <div className="flex flex-wrap items-center gap-2 border border-success bg-card p-3" role="status">
                <span className="mr-2 text-sm">{tl.saved}</span>
                <Button asChild variant="secondary">
                  <Link href={`/${locale}/teacher/documents/${saved.student}`}>
                    <FileText aria-hidden />
                    {tl.openStudent}
                  </Link>
                </Button>
                <Button asChild variant="secondary">
                  <Link href={`/${locale}/teacher/documents/${saved.key}`}>
                    <FileCheck2 aria-hidden />
                    {tl.openKey}
                  </Link>
                </Button>
              </div>
            ) : (
              <Button onClick={save} disabled={saving}>
                {saving ? <LoaderCircle aria-hidden className="animate-spin motion-reduce:animate-none" /> : <Save aria-hidden />}
                {saving ? tq.saving : tq.save}
              </Button>
            )}
            <LabView tq={tq} tl={tl} lab={lab} />
          </div>
        ) : null}
      </div>
    </div>
  );
}

/** Работа на экране: бланк, ожидаемые результаты, ответы и вывод — по кнопке «Показать ключ». Текст AI — только как текст. */
function LabView({ tq, tl, lab }: { tq: TQ; tl: TL; lab: LabDocument }) {
  const [showKey, setShowKey] = useState(false);
  const theory = paragraphsOf(lab.theory);
  return (
    <article className="space-y-6" data-testid="lab-document">
      <header className="space-y-2 border-b border-border pb-4">
        <h2 className="text-2xl font-bold tracking-tight">{lab.title}</h2>
        <p className="text-sm text-muted-foreground">
          {tl.kinds[lab.kind as Form["kind"]] ?? lab.kind} · {lab.subject} · {lab.grade} · {lab.topic}
        </p>
      </header>
      <div className="flex justify-end">
        <Button variant="secondary" onClick={() => setShowKey(!showKey)} aria-expanded={showKey}>
          {showKey ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
          {showKey ? tq.hideKey : tq.showKey}
        </Button>
      </div>
      {lab.learningObjectives.length > 0 ? (
        <section className="space-y-1 text-sm">
          <h3 className="font-semibold">{tq.learningObjectives}</h3>
          <ul className="list-disc pl-5">
            {lab.learningObjectives.map((o) => (
              <li key={o.code}>
                <span className="font-medium">{o.code}</span> {o.text}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <section className="space-y-1">
        <h3 className="text-lg font-semibold">{tl.goal}</h3>
        <p className="max-w-prose">{lab.goal}</p>
      </section>
      {lab.equipment.length > 0 ? (
        <section className="space-y-1" data-testid="lab-equipment">
          <h3 className="text-lg font-semibold">{tl.equipment}</h3>
          <ul className="list-disc pl-5">
            {lab.equipment.map((e, i) => (
              <li key={i}>{e}</li>
            ))}
          </ul>
        </section>
      ) : null}
      {lab.safety.length > 0 ? (
        <section className="space-y-1 border-l-4 border-warning pl-3" data-testid="lab-safety">
          <h3 className="text-lg font-semibold">{tl.safety}</h3>
          <ul className="list-disc pl-5">
            {lab.safety.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ul>
        </section>
      ) : null}
      {theory.length > 0 ? (
        <section className="space-y-2">
          <h3 className="text-lg font-semibold">{tl.theory}</h3>
          {theory.map((p, i) => (
            <p key={i} className="max-w-prose">
              {p}
            </p>
          ))}
        </section>
      ) : null}
      <section className="space-y-2">
        <h3 className="text-lg font-semibold">{stepsTitle(lab, tl)}</h3>
        <ol className="space-y-2">
          {lab.steps.map((s) => (
            <li key={s.number} className="border border-border bg-card p-3" data-testid="lab-step">
              <p>
                <span className="font-semibold">{s.number}.</span> {s.text}
              </p>
              {showKey ? (
                <p className="mt-2 border-l-4 border-success pl-3 text-sm" data-testid="lab-key">
                  <span className="font-medium">{tl.expected}:</span> {s.expected}
                </p>
              ) : null}
            </li>
          ))}
        </ol>
      </section>
      {lab.resultTable.columns.length > 0 ? (
        <section className="space-y-2" data-testid="lab-table">
          <h3 className="text-lg font-semibold">{tl.table}</h3>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr>
                  <th className="border border-border p-2 text-left">№</th>
                  {lab.resultTable.columns.map((c, i) => (
                    <th key={i} className="border border-border p-2 text-left">
                      {c}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {Array.from({ length: Number(lab.resultTable.rows) }, (_, r) => (
                  <tr key={r}>
                    <td className="border border-border p-2">{r + 1}</td>
                    {lab.resultTable.columns.map((_, i) => (
                      <td key={i} className="h-9 border border-border p-2" />
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}
      <section className="space-y-2">
        <h3 className="text-lg font-semibold">{tl.questions}</h3>
        <ol className="list-decimal space-y-2 pl-5">
          {lab.questions.map((q, i) => (
            <li key={i}>
              {q.text}
              {showKey ? (
                <p className="mt-1 border-l-4 border-success pl-3 text-sm" data-testid="lab-key">
                  <span className="font-medium">{tq.answer}:</span> {q.answer}
                </p>
              ) : null}
            </li>
          ))}
        </ol>
      </section>
      <section className="space-y-1">
        <h3 className="text-lg font-semibold">{showKey ? tl.expectedConclusion : tl.conclusion}</h3>
        {showKey ? (
          <p className="max-w-prose border-l-4 border-success pl-3" data-testid="lab-key">
            {lab.conclusion}
          </p>
        ) : (
          <p className="text-muted-foreground">{tl.conclusionLine}</p>
        )}
      </section>
      <section className="space-y-1" data-testid="lab-criteria">
        <h3 className="text-lg font-semibold">{tl.criteria}</h3>
        <ul className="list-disc pl-5">
          {lab.criteria.map((c, i) => (
            <li key={i}>
              {c.text} — {fmt(tq.points, { n: String(c.points) })}
            </li>
          ))}
        </ul>
        <p className="text-sm font-medium">{fmt(tq.totalLine, { n: String(totalPoints(lab)) })}</p>
      </section>
      {lab.sources.length > 0 ? (
        <section className="text-sm text-muted-foreground">
          <h3 className="font-medium">{tq.sources}</h3>
          <ul className="list-disc pl-5">
            {lab.sources.map((s) => (
              <li key={s.id}>{s.title}</li>
            ))}
          </ul>
        </section>
      ) : null}
    </article>
  );
}
