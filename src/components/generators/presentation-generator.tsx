"use client";

import { Coins, FileText, LoaderCircle, Presentation, Save } from "lucide-react";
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
import { presentationToDeck, THEMES, validatePresentationForm, type PresentationForm as Form, type SlideImage } from "@/lib/slides";
import { PresentationViewer } from "@/components/presentations/presentation-viewer";

type TQ = Dictionary["quiz"];
type TL = Dictionary["presentation"];
type ErrorKey = keyof TL["errors"];
const POLL_MS = 1500;
const fieldClass =
  "w-full min-w-0 rounded-sm border border-input bg-card px-3 py-2 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:bg-input/30";

/** Сколько слайдов получают фото автоматически: подбор идёт по одному запросу, чтобы не упереться в лимит поиска. */
const AUTO_IMAGES_MAX = 6;

type Found = { items: { id: string }[] };

/**
 * Автоподбор фото (ADR-0068): по «imageQuery» слайда — первая подходящая картинка с открытой лицензией из Openverse,
 * сохранённая у учителя (сервер скачивает и проверяет её). Неудача по одному слайду просто оставляет слайд без картинки.
 */
async function pickImage(query: string): Promise<SlideImage | null> {
  const found = await api("GET", `/images/search?q=${encodeURIComponent(query.slice(0, 100))}&page=1`);
  if (!found.ok) return null;
  for (const item of ((await found.json()) as Found).items.slice(0, 3)) {
    const saved = await api("POST", "/images", { externalId: item.id });
    if (saved.ok) {
      const img = (await saved.json()) as SlideImage;
      return { id: img.id, credit: img.credit, width: img.width, height: img.height };
    }
    if (saved.status === 409 || saved.status === 429) return null; // лимит картинок или запросов — дальше не пробуем
  }
  return null;
}

function newKey(): string {
  return crypto.randomUUID().replaceAll("-", "");
}

export function PresentationGenerator({
  tq,
  tl,
  locale,
  initialCredits,
}: {
  tq: TQ;
  tl: TL;
  locale: Locale;
  initialCredits: Credits;
}) {
  const [form, setForm] = useState<Form>({ subject: "", grade: "", topic: "", slideCount: "10", theme: "ocean", notes: "", language: locale });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<ErrorKey | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [credits, setCredits] = useState(initialCredits);
  const [generation, setGeneration] = useState<Generation | null>(null);
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<string | null>(null);
  const keyRef = useRef<string>(newKey());
  const [autoImages, setAutoImages] = useState(true);
  const [images, setImages] = useState<Record<number, SlideImage>>({});
  const [picking, setPicking] = useState<{ done: number; total: number } | null>(null);
  const pickedFor = useRef<string | null>(null);

  const price = Number(credits.prices.find((p) => p.tool === "presentation")?.credits ?? 0);
  const balance = Number(credits.balance);
  const reserved = Number(credits.reserved);
  const running = generation?.status === "Pending" || generation?.status === "Running";

  const update = (patch: Partial<Form>) => {
    setForm((current) => ({ ...current, ...patch }));
    keyRef.current = newKey(); // другая форма — другая попытка
  };
  const set = (key: "subject" | "grade" | "topic" | "slideCount" | "notes") => (e: { target: { value: string } }) => update({ [key]: e.target.value } as Partial<Form>);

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

  // После готовой презентации — подбор фото к слайдам со списком и к титульному (по одному, по порядку).
  useEffect(() => {
    const ready = generation?.status === "Succeeded" ? generation.presentation : null;
    if (!ready || !generation || !autoImages || pickedFor.current === generation.id) return;
    pickedFor.current = generation.id;
    const targets = ready.slides.filter((s) => (s.layout === "bullets" || s.layout === "title") && s.imageQuery.trim()).slice(0, AUTO_IMAGES_MAX);
    if (targets.length === 0) return;
    let stopped = false;
    void (async () => {
      setPicking({ done: 0, total: targets.length });
      for (const [i, slide] of targets.entries()) {
        const image = await pickImage(slide.imageQuery.trim());
        if (stopped) return;
        if (image) setImages((current) => ({ ...current, [Number(slide.number)]: image }));
        setPicking({ done: i + 1, total: targets.length });
      }
      setPicking(null);
    })();
    return () => {
      stopped = true;
      pickedFor.current = null;
    };
  }, [generation, autoImages]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const local = validatePresentationForm(form);
    setErrors(local);
    setError(null);
    setNotice(null);
    setSaved(null);
    if (Object.keys(local).length > 0) return;
    setImages({});
    setPicking(null);

    setBusy(true);
    const response = await api(
      "POST",
      "/generators/presentation",
      {
        subject: form.subject.trim(),
        grade: form.grade.trim(),
        topic: form.topic.trim(),
        slideCount: Number(form.slideCount),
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

  /** Один документ вида «presentation» в схеме слайдов с выбранным оформлением. */
  async function save() {
    const p = generation?.presentation;
    if (!p || !generation) return;
    setSaving(true);
    const response = await api("POST", "/documents", { title: p.title.slice(0, 200), kind: "presentation", content: presentationToDeck(p, form.theme, images), sourceGenerationId: generation.id });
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
  const p = generation?.status === "Succeeded" ? (generation.presentation ?? null) : null;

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
            <Field label={tl.slideCount} error={fieldMessage(errors.slideCount)}>
              {(a) => <TextInput {...a} name="slideCount" type="number" inputMode="numeric" min={5} max={20} value={form.slideCount} onChange={set("slideCount")} />}
            </Field>
            <Field label={tl.theme} error={fieldMessage(errors.theme)}>
              {(a) => (
                <select {...a} name="theme" className={`${fieldClass} h-10 py-0`} value={form.theme} onChange={(e) => setForm((f) => ({ ...f, theme: e.target.value as Form["theme"] }))}>
                  {THEMES.map((k) => (
                    <option key={k} value={k}>
                      {tl.themes[k]}
                    </option>
                  ))}
                </select>
              )}
            </Field>
          </div>
          <Field label={tq.notes} hint={tl.notesHint} error={fieldMessage(errors.notes)}>
            {(a) => <textarea {...a} name="notes" rows={2} maxLength={1000} className={fieldClass} value={form.notes} onChange={set("notes")} />}
          </Field>
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" name="autoImages" className="mt-0.5 size-4 accent-primary" checked={autoImages} onChange={(e) => setAutoImages(e.target.checked)} />
            <span>{tl.autoImages}</span>
          </label>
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
            {busy || running ? <LoaderCircle aria-hidden className="animate-spin motion-reduce:animate-none" /> : <Presentation aria-hidden />}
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
        {p ? (
          <div className="space-y-4">
            {generation?.mock ? <StatePanel variant="offline" title={tl.mock} /> : null}
            {p.warnings.length > 0 ? (
              <StatePanel variant="offline" title={tq.warnings}>
                <ul className="list-disc pl-5">
                  {p.warnings.map((w, i) => (
                    <li key={i}>{w}</li>
                  ))}
                </ul>
              </StatePanel>
            ) : null}
            {picking ? (
              <p className="flex items-center gap-2 text-sm" role="status">
                <LoaderCircle aria-hidden className="size-4 animate-spin motion-reduce:animate-none" />
                {fmt(tl.picking, { done: String(picking.done), total: String(picking.total) })}
              </p>
            ) : Object.keys(images).length > 0 ? (
              <p className="text-sm text-muted-foreground" role="status">
                {fmt(tl.picked, { n: String(Object.keys(images).length) })}
              </p>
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
              <Button onClick={save} disabled={saving || picking !== null}>
                {saving ? <LoaderCircle aria-hidden className="animate-spin motion-reduce:animate-none" /> : <Save aria-hidden />}
                {saving ? tq.saving : tq.save}
              </Button>
            )}
            <PresentationViewer deck={presentationToDeck(p, form.theme, images)} t={tl} />
          </div>
        ) : null}
      </div>
    </div>
  );
}
