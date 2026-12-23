"use client";

import { BadgeCheck, Plus, RotateCcw, Save, Send, Trash2, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useState, type FormEvent } from "react";
import { QuizEditor } from "@/components/assignments/quiz-editor";
import { StatePanel } from "@/components/state-panel";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import type { Dictionary } from "@/i18n/dictionaries";
import { api } from "@/lib/api/browser";
import type { Question } from "@/lib/assignment-quiz";
import { ASSIGNMENT_KINDS, MAX_CRITERIA, MAX_SCORE, dueToInput, dueToIso } from "@/lib/assignments";
import { fmt } from "@/lib/format";

type T = Dictionary["assignments"];
type Criterion = { name: string; maxPoints: number };
type Message = { ok: boolean; text: string } | null;

/** graded — есть оценки: баллы и критерии не меняются. started — кто-то начал работу: у теста меняется только ключ. */
export type AssignmentDraft = { subject: string; title: string; instructions: string; kind: string; dueAt: string | null; allowLate: boolean; maxAttempts: number; maxScore: number; criteria: Criterion[]; graded: boolean; questions: Question[]; started: boolean };

const fieldClass =
  "h-10 w-full rounded-sm border border-input bg-card px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm";

/** Текст ошибки по коду `assignments.*` / `files.*`; 400 без кода — подсказка про критерии или название. */
export async function assignmentError(response: Response, t: T): Promise<string> {
  const errors = t.errors as Record<string, string>;
  let body: { code?: string; errors?: Record<string, unknown> } = {};
  try {
    body = (await response.json()) as typeof body;
  } catch {
    // тело не JSON — общий текст
  }
  if (body.code && errors[body.code]) return errors[body.code];
  if (body.errors && "questions" in body.errors) return errors.questions;
  if (body.errors && "maxScore" in body.errors) return errors.maxScore;
  if (body.errors && "criteria" in body.errors) return errors.criteria;
  if (response.status === 400) return errors.title;
  if (response.status === 403) return errors.forbidden;
  if (response.status === 429) return errors.rateLimited;
  return errors.failed;
}

function Feedback({ message }: { message: Message }) {
  if (!message) return null;
  return message.ok ? (
    <p role="status" className="text-sm text-success">
      {message.text}
    </p>
  ) : (
    <StatePanel variant="error" title={message.text} />
  );
}

/**
 * Новое задание или изменение своего (assignmentId + initial). Ученики открывают его по ссылке или коду (ADR-0095).
 */
export function AssignmentForm({ t, quizLabels, locale, assignmentId, initial }: { t: T; quizLabels: Dictionary["quiz"]; locale: string; assignmentId?: string; initial?: AssignmentDraft }) {
  const router = useRouter();
  const id = useId();
  const [subject, setSubject] = useState(initial?.subject ?? "");
  const [title, setTitle] = useState(initial?.title ?? "");
  const [instructions, setInstructions] = useState(initial?.instructions ?? "");
  const [kind, setKind] = useState(initial?.kind ?? "homework");
  const [due, setDue] = useState(dueToInput(initial?.dueAt));
  const [allowLate, setAllowLate] = useState(initial?.allowLate ?? false);
  const [maxScore, setMaxScore] = useState(initial?.maxScore ?? 10);
  const [criteria, setCriteria] = useState<Criterion[]>(initial?.criteria ?? []);
  const [questions, setQuestions] = useState<Question[]>(initial?.questions ?? []);
  const started = initial?.started ?? false;
  const frozen = initial?.graded ?? false;
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Message>(null);
  const setCriterion = (index: number, patch: Partial<Criterion>) => setCriteria(criteria.map((c, i) => (i === index ? { ...c, ...patch } : c)));
  const kinds = t.kinds as Record<string, string>;

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setMessage(null);
    const body = { subject, title, instructions, kind, dueAt: dueToIso(due), allowLate, maxAttempts: initial?.maxAttempts ?? 1, maxScore, criteria, questions };
    const response = assignmentId
      ? await api("PUT", `/assignments/${assignmentId}`, body)
      : await api("POST", "/assignments", body);
    setBusy(false);
    if (!response.ok) {
      setMessage({ ok: false, text: await assignmentError(response, t) });
      return;
    }
    if (!assignmentId) {
      // Ссылка, код и QR — на странице задания.
      const { id: createdId } = (await response.json()) as { id: string };
      router.push(`/${locale}/teacher/assignments/${createdId}`);
      return;
    }
    setMessage({ ok: true, text: t.saved });
    router.refresh();
  }

  return (
    <form onSubmit={submit} className="space-y-4" data-testid={assignmentId ? "assignment-edit" : "assignment-create"}>
      <div className="space-y-1">
        <label htmlFor={`${id}-subject`} className="text-sm font-medium">
          {t.subject}
        </label>
        <input id={`${id}-subject`} className={fieldClass} value={subject} maxLength={100} required onChange={(e) => setSubject(e.target.value)} />
      </div>
      <div className="space-y-1">
        <label htmlFor={`${id}-title`} className="text-sm font-medium">
          {t.name}
        </label>
        <input id={`${id}-title`} className={fieldClass} value={title} maxLength={200} required onChange={(e) => setTitle(e.target.value)} />
      </div>
      <div className="space-y-1">
        <label htmlFor={`${id}-instructions`} className="text-sm font-medium">
          {t.instructions}
        </label>
        <textarea
          id={`${id}-instructions`}
          className="min-h-28 w-full rounded-sm border border-input bg-card px-3 py-2 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm"
          value={instructions}
          maxLength={20000}
          onChange={(e) => setInstructions(e.target.value)}
        />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1">
          <label htmlFor={`${id}-kind`} className="text-sm font-medium">
            {t.kind}
          </label>
          <select id={`${id}-kind`} className={fieldClass} value={kind} onChange={(e) => setKind(e.target.value)}>
            {ASSIGNMENT_KINDS.map((k) => (
              <option key={k} value={k}>
                {kinds[k]}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1">
          <label htmlFor={`${id}-due`} className="text-sm font-medium">
            {t.due}
          </label>
          <input id={`${id}-due`} type="datetime-local" className={fieldClass} value={due} onChange={(e) => setDue(e.target.value)} />
        </div>
      </div>
      {criteria.length === 0 && (questions.length > 0 || !started) ? (
        <fieldset className="min-w-0 space-y-3 border border-border p-4">
          <legend className="px-1 text-sm font-medium">{t.test.title}</legend>
          <QuizEditor t={t.test} labels={quizLabels} locale={locale} questions={questions} started={started} onChange={setQuestions} />
        </fieldset>
      ) : null}
      {questions.length > 0 ? null : (
        <fieldset className="space-y-3 border border-border p-4" disabled={frozen}>
          <legend className="px-1 text-sm font-medium">{t.criteria}</legend>
          <p className="text-sm text-muted-foreground">{frozen ? t.frozen : t.criteriaHint}</p>
          {criteria.map((c, i) => (
            <div key={i} className="flex items-center gap-2">
              <input
                className={fieldClass}
                aria-label={fmt(t.criterion, { n: String(i + 1) })}
                placeholder={fmt(t.criterion, { n: String(i + 1) })}
                value={c.name}
                maxLength={200}
                required
                onChange={(e) => setCriterion(i, { name: e.target.value })}
              />
              <input
                type="number"
                min={1}
                max={MAX_SCORE}
                className={`${fieldClass} max-w-20`}
                aria-label={fmt(t.criterionPoints, { n: String(i + 1) })}
                value={c.maxPoints || ""}
                required
                onChange={(e) => setCriterion(i, { maxPoints: Number(e.target.value) })}
              />
              {frozen ? null : (
                <Button type="button" variant="ghost" size="icon" aria-label={fmt(t.removeCriterion, { n: String(i + 1) })} onClick={() => setCriteria(criteria.filter((_, j) => j !== i))}>
                  <X className="size-4" aria-hidden />
                </Button>
              )}
            </div>
          ))}
          {criteria.length > 0 ? (
            <p className="text-sm font-medium tabular-nums">{fmt(t.total, { n: String(criteria.reduce((sum, c) => sum + c.maxPoints, 0)) })}</p>
          ) : (
            <div className="max-w-40 space-y-1">
              <label htmlFor={`${id}-max`} className="text-sm font-medium">
                {t.maxScore}
              </label>
              <input id={`${id}-max`} type="number" min={1} max={MAX_SCORE} required className={fieldClass} value={maxScore || ""} onChange={(e) => setMaxScore(Number(e.target.value))} />
            </div>
          )}
          {criteria.length < MAX_CRITERIA && !frozen ? (
            <Button type="button" variant="outline" onClick={() => setCriteria([...criteria, { name: "", maxPoints: 1 }])}>
              <Plus className="size-4" aria-hidden />
              {t.addCriterion}
            </Button>
          ) : null}
        </fieldset>
      )}
      <label className="flex min-h-10 items-center gap-2 text-sm">
        <Checkbox checked={allowLate} onCheckedChange={(v) => setAllowLate(v === true)} />
        {t.allowLate}
      </label>
      <Feedback message={message} />
      <Button type="submit" disabled={busy}>
        {assignmentId ? <Save className="size-4" aria-hidden /> : <Send className="size-4" aria-hidden />}
        {assignmentId ? t.save : t.giveAssignment}
      </Button>
    </form>
  );
}

/** Удалить своё задание, пока никто не сдал (иначе сервер ответит 409). */
export function DeleteAssignment({ t, assignmentId, listHref }: { t: T; assignmentId: string; listHref: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function remove() {
    if (!window.confirm(t.deleteConfirm)) return;
    setBusy(true);
    const response = await api("DELETE", `/assignments/${assignmentId}`);
    setBusy(false);
    if (!response.ok) {
      setError(await assignmentError(response, t));
      return;
    }
    router.push(listHref);
  }

  return (
    <div className="space-y-2">
      <Button type="button" variant="destructive" onClick={remove} disabled={busy} data-testid="assignment-delete">
        <Trash2 className="size-4" aria-hidden />
        {t.delete}
      </Button>
      {error ? <StatePanel variant="error" title={error} /> : null}
    </div>
  );
}

/** Подтвердить автопроверку всех сданных тестов (ADR-0091): ученики увидят оценки. */
export function PublishAuto({ t, assignmentId, count }: { t: T; assignmentId: string; count: number }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Message>(null);

  async function publish() {
    setBusy(true);
    setMessage(null);
    const response = await api("POST", `/assignments/${assignmentId}/publish-auto`);
    setBusy(false);
    if (!response.ok) {
      setMessage({ ok: false, text: await assignmentError(response, t) });
      return;
    }
    const { published } = (await response.json()) as { published: number };
    setMessage({ ok: true, text: fmt(t.test.publishedAll, { n: String(published) }) });
    router.refresh();
  }

  if (count === 0 && !message) return null;
  return (
    <div className="space-y-2" data-testid="publish-auto">
      {count > 0 ? (
        <>
          <p className="text-sm text-muted-foreground">{t.test.publishAllHint}</p>
          <Button type="button" onClick={publish} disabled={busy}>
            <BadgeCheck className="size-4" aria-hidden />
            {fmt(t.test.publishAll, { n: String(count) })}
          </Button>
        </>
      ) : null}
      <Feedback message={message} />
    </div>
  );
}

/**
 * Оценка сданной работы (ADR-0090): баллы по критериям или одной суммой. suggested — баллы автопроверки теста, учитель может
 * их поправить. current — уже опубликованная оценка за эту сдачу:
 * тогда это исправление и нужна причина. version защищает от оценки работы, которая успела измениться.
 */
export function GradeForm({
  t,
  assignmentId,
  studentId,
  version,
  maxScore,
  criteria,
  suggested,
  suggestedComment,
  current,
}: {
  t: T;
  assignmentId: string;
  studentId: string;
  version: number;
  maxScore: number;
  criteria: Criterion[];
  suggested?: (number | null)[];
  suggestedComment?: string;
  current: { points: number[]; score: number; comment: string } | null;
}) {
  const g = t.grade;
  const router = useRouter();
  const id = useId();
  // Пустое поле — балл ещё не поставлен: ноль учитель ставит сам.
  const [points, setPoints] = useState<string[]>(criteria.length > 0 ? criteria.map((_, i) => String(current?.points[i] ?? suggested?.[i] ?? "")) : [String(current?.score ?? suggested?.[0] ?? "")]);
  const [comment, setComment] = useState(current?.comment ?? suggestedComment ?? "");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Message>(null);
  const fields = criteria.length > 0 ? criteria : [{ name: fmt(g.score, { max: String(maxScore) }), maxPoints: maxScore }];

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setMessage(null);
    const numbers = points.map(Number);
    const response = await api("POST", `/assignments/${assignmentId}/submissions/${studentId}/grade`, {
      version,
      points: criteria.length > 0 ? numbers : null,
      score: criteria.length > 0 ? null : numbers[0],
      comment,
      reason,
    });
    setBusy(false);
    if (!response.ok) {
      setMessage({ ok: false, text: await assignmentError(response, t) });
      return;
    }
    setReason("");
    setMessage({ ok: true, text: g.published });
    router.refresh();
  }

  return (
    <form onSubmit={submit} className="space-y-4" data-testid="grade-form">
      {fields.map((c, i) => (
        <div key={i} className="flex items-center justify-between gap-4">
          <label htmlFor={`${id}-p${i}`} className="min-w-0 break-words text-sm">
            {c.name}
          </label>
          <span className="flex shrink-0 items-center gap-2 text-sm tabular-nums">
            <input
              id={`${id}-p${i}`}
              type="number"
              min={0}
              max={c.maxPoints}
              required
              className={`${fieldClass} max-w-20`}
              value={points[i]}
              onChange={(e) => setPoints(points.map((p, j) => (j === i ? e.target.value : p)))}
            />
            <span className="whitespace-nowrap">/ {c.maxPoints}</span>
          </span>
        </div>
      ))}
      {criteria.length > 0 ? (
        <p className="font-semibold tabular-nums">{fmt(g.total, { n: String(points.reduce((sum, p) => sum + Number(p), 0)), max: String(maxScore) })}</p>
      ) : null}
      <div className="space-y-1">
        <label htmlFor={`${id}-comment`} className="text-sm font-medium">
          {g.comment}
        </label>
        <textarea
          id={`${id}-comment`}
          maxLength={5000}
          className="min-h-20 w-full rounded-sm border border-input bg-card px-3 py-2 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm"
          value={comment}
          onChange={(e) => setComment(e.target.value)}
        />
      </div>
      {current ? (
        <div className="space-y-1">
          <label htmlFor={`${id}-reason`} className="text-sm font-medium">
            {g.reason}
          </label>
          <input id={`${id}-reason`} required maxLength={500} aria-describedby={`${id}-reason-hint`} className={fieldClass} value={reason} onChange={(e) => setReason(e.target.value)} />
          <p id={`${id}-reason-hint`} className="text-xs text-muted-foreground">
            {g.reasonHint}
          </p>
        </div>
      ) : null}
      <Feedback message={message} />
      <Button type="submit" disabled={busy}>
        <BadgeCheck className="size-4" aria-hidden />
        {current ? g.correct : g.publish}
      </Button>
    </form>
  );
}

/** Вернуть сданную или проверенную работу на доработку с комментарием. */
export function ReturnForm({ t, assignmentId, studentId }: { t: T; assignmentId: string; studentId: string }) {
  const router = useRouter();
  const id = useId();
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Message>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    const response = await api("POST", `/assignments/${assignmentId}/submissions/${studentId}/return`, { comment });
    setBusy(false);
    if (!response.ok) {
      setMessage({ ok: false, text: await assignmentError(response, t) });
      return;
    }
    setComment("");
    setMessage({ ok: true, text: t.returned });
    router.refresh();
  }

  return (
    <form onSubmit={submit} className="space-y-3" data-testid="return-form">
      <label htmlFor={`${id}-comment`} className="text-sm font-medium">
        {t.comment}
      </label>
      <textarea
        id={`${id}-comment`}
        required
        maxLength={50000}
        className="min-h-20 w-full rounded-sm border border-input bg-card px-3 py-2 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm"
        value={comment}
        onChange={(e) => setComment(e.target.value)}
      />
      <Feedback message={message} />
      <Button type="submit" variant="outline" disabled={busy || comment.trim().length === 0}>
        <RotateCcw className="size-4" aria-hidden />
        {t.returnAction}
      </Button>
    </form>
  );
}
