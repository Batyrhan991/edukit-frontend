"use client";

import { RotateCcw, Save, Send, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useState, type FormEvent } from "react";
import { StatePanel } from "@/components/state-panel";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import type { Dictionary } from "@/i18n/dictionaries";
import { api } from "@/lib/api/browser";
import { ASSIGNMENT_KINDS, MAX_ATTEMPTS, dueToInput, dueToIso } from "@/lib/assignments";

type T = Dictionary["assignments"];
type Message = { ok: boolean; text: string } | null;

/** Нагрузка учителя: класс × предмет, по которой можно дать задание. */
export type LoadOption = { classId: string; subjectId: string; label: string };

/** studentIds — кому выдано (null — всему классу); при изменении отправляется как было, чтобы не расширить круг получателей. */
export type AssignmentDraft = { title: string; instructions: string; kind: string; dueAt: string | null; allowLate: boolean; maxAttempts: number; studentIds: string[] | null };

const fieldClass =
  "h-10 w-full rounded-sm border border-input bg-card px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm";

/** Текст ошибки по коду `assignments.*` / `files.*`; 400 без кода — подсказка про название. */
export async function assignmentError(response: Response, t: T): Promise<string> {
  const errors = t.errors as Record<string, string>;
  let code: string | undefined;
  try {
    code = ((await response.json()) as { code?: string }).code;
  } catch {
    // тело не JSON — общий текст
  }
  if (code && errors[code]) return errors[code];
  if (response.status === 400) return errors.title;
  if (response.status === 403) return errors.forbidden;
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
 * Новое задание (loads — нагрузка учителя) или изменение своего (assignmentId + initial). Класс и предмет у готового
 * задания не меняются. Задание выдаётся всему классу.
 */
export function AssignmentForm({ t, orgId, loads, assignmentId, initial }: { t: T; orgId: string; loads?: LoadOption[]; assignmentId?: string; initial?: AssignmentDraft }) {
  const router = useRouter();
  const id = useId();
  const [load, setLoad] = useState(0);
  const [title, setTitle] = useState(initial?.title ?? "");
  const [instructions, setInstructions] = useState(initial?.instructions ?? "");
  const [kind, setKind] = useState(initial?.kind ?? "homework");
  const [due, setDue] = useState(dueToInput(initial?.dueAt));
  const [allowLate, setAllowLate] = useState(initial?.allowLate ?? false);
  const [attempts, setAttempts] = useState(initial?.maxAttempts ?? 1);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Message>(null);
  const kinds = t.kinds as Record<string, string>;

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setMessage(null);
    const body = { title, instructions, kind, dueAt: dueToIso(due), allowLate, maxAttempts: attempts };
    const target = loads?.[load];
    const response = assignmentId
      ? await api("PUT", `/organizations/${orgId}/assignments/${assignmentId}`, { ...body, studentIds: initial?.studentIds ?? null })
      : await api("POST", `/organizations/${orgId}/assignments`, { ...body, classId: target?.classId, subjectId: target?.subjectId });
    setBusy(false);
    if (!response.ok) {
      setMessage({ ok: false, text: await assignmentError(response, t) });
      return;
    }
    setMessage({ ok: true, text: assignmentId ? t.saved : t.created });
    if (!assignmentId) {
      setTitle("");
      setInstructions("");
      setDue("");
    }
    router.refresh();
  }

  return (
    <form onSubmit={submit} className="space-y-4" data-testid={assignmentId ? "assignment-edit" : "assignment-create"}>
      {loads ? (
        <div className="space-y-1">
          <label htmlFor={`${id}-load`} className="text-sm font-medium">
            {t.load}
          </label>
          <select id={`${id}-load`} className={fieldClass} value={load} onChange={(e) => setLoad(Number(e.target.value))}>
            {loads.map((l, i) => (
              <option key={`${l.classId}-${l.subjectId}`} value={i}>
                {l.label}
              </option>
            ))}
          </select>
        </div>
      ) : null}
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
      <div className="grid gap-4 sm:grid-cols-3">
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
        <div className="space-y-1">
          <label htmlFor={`${id}-attempts`} className="text-sm font-medium">
            {t.attempts}
          </label>
          <input
            id={`${id}-attempts`}
            type="number"
            min={1}
            max={MAX_ATTEMPTS}
            className={fieldClass}
            value={attempts}
            onChange={(e) => setAttempts(Math.min(MAX_ATTEMPTS, Math.max(1, Number(e.target.value) || 1)))}
          />
        </div>
      </div>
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
export function DeleteAssignment({ t, orgId, assignmentId, listHref }: { t: T; orgId: string; assignmentId: string; listHref: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function remove() {
    if (!window.confirm(t.deleteConfirm)) return;
    setBusy(true);
    const response = await api("DELETE", `/organizations/${orgId}/assignments/${assignmentId}`);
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

/** Вернуть сданную работу на доработку с комментарием. */
export function ReturnForm({ t, orgId, assignmentId, studentId }: { t: T; orgId: string; assignmentId: string; studentId: string }) {
  const router = useRouter();
  const id = useId();
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Message>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    const response = await api("POST", `/organizations/${orgId}/assignments/${assignmentId}/submissions/${studentId}/return`, { comment });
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
