"use client";

import { Archive, ArchiveRestore, Check, Copy, KeyRound, Link2, Plus, QrCode as QrIcon, Trash2, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { QrCode } from "@/components/auth/qr-code";
import { StatePanel } from "@/components/state-panel";
import { Button } from "@/components/ui/button";
import type { Dictionary } from "@/i18n/dictionaries";
import { api } from "@/lib/api/browser";
import { fmt, formatDateTime } from "@/lib/format";
import { classJoinLink, gradeName } from "@/lib/organizations";

type T = Dictionary["classes"];
type Message = { ok: boolean; text: string } | null;

export const GRADES = Array.from({ length: 13 }, (_, i) => i);

const fieldClass =
  "h-10 w-full rounded-sm border border-input bg-card px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm";

/** Текст ошибки по коду сервера (`class.*`); неизвестный — общий. */
export async function classErrorText(response: Response, t: T): Promise<string> {
  const errors = t.errors as Record<string, string>;
  try {
    const body = (await response.json()) as { code?: string; errors?: Record<string, string[]> };
    if (body.code && errors[body.code]) return errors[body.code];
    if (body.errors?.login) return errors.login;
    if (body.errors?.password) return errors.password;
  } catch {
    // тело не JSON — общий текст
  }

  return response.status === 403 ? errors.forbidden : errors.failed;
}

/** Название и параллель: и для нового класса, и для переименования. */
function ClassFields({ t, name, grade, setName, setGrade }: { t: T; name: string; grade: number; setName: (v: string) => void; setGrade: (v: number) => void }) {
  return (
    <>
      <label className="grid min-w-40 flex-1 gap-1.5 text-sm font-medium">
        {t.name}
        <input value={name} onChange={(e) => setName(e.target.value)} required maxLength={20} placeholder={t.namePlaceholder} className={fieldClass} data-testid="class-name" />
      </label>
      <label className="grid w-36 gap-1.5 text-sm font-medium">
        {t.grade}
        <select value={grade} onChange={(e) => setGrade(Number(e.target.value))} className={fieldClass}>
          {GRADES.map((g) => (
            <option key={g} value={g}>
              {gradeName(t, g)}
            </option>
          ))}
        </select>
      </label>
    </>
  );
}

export function ClassCreateForm({ t, orgId }: { t: T; orgId: string }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [grade, setGrade] = useState(1);
  const [message, setMessage] = useState<Message>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMessage(null);
    const response = await api("POST", `/organizations/${orgId}/classes`, { name: name.trim(), grade });
    setBusy(false);
    if (response.ok) {
      setName("");
      router.refresh();
    } else {
      setMessage({ ok: false, text: await classErrorText(response, t) });
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3 border border-border bg-card p-5" aria-labelledby="class-create-title">
      <h3 id="class-create-title" className="font-semibold">
        {t.create}
      </h3>
      <div className="flex flex-wrap items-end gap-2">
        <ClassFields t={t} name={name} grade={grade} setName={setName} setGrade={setGrade} />
        <Button type="submit" disabled={busy} data-testid="class-create">
          <Plus aria-hidden />
          {t.add}
        </Button>
      </div>
      {message ? <StatePanel variant="error" title={message.text} /> : null}
    </form>
  );
}

/** Переименование и архив — для тех, кто управляет классами. */
export function ClassSettings({ t, orgId, classId, initialName, initialGrade, archived }: { t: T; orgId: string; classId: string; initialName: string; initialGrade: number; archived: boolean }) {
  const router = useRouter();
  const [name, setName] = useState(initialName);
  const [grade, setGrade] = useState(initialGrade);
  const [message, setMessage] = useState<Message>(null);
  const [busy, setBusy] = useState(false);

  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    const response = await api("PUT", `/organizations/${orgId}/classes/${classId}`, { name: name.trim(), grade });
    setBusy(false);
    setMessage(response.ok ? { ok: true, text: t.saved } : { ok: false, text: await classErrorText(response, t) });
    if (response.ok) router.refresh();
  }

  async function toggleArchive() {
    if (!archived && !window.confirm(t.archiveConfirm)) return;
    setBusy(true);
    const response = await api("POST", `/organizations/${orgId}/classes/${classId}/archive`, { archived: !archived });
    setBusy(false);
    if (response.ok) router.refresh();
    else setMessage({ ok: false, text: await classErrorText(response, t) });
  }

  return (
    <section className="space-y-3 border border-border bg-card p-5" aria-labelledby="class-settings-title">
      <h2 id="class-settings-title" className="text-lg font-semibold">
        {t.settings}
      </h2>
      <form onSubmit={save} className="flex flex-wrap items-end gap-2">
        <ClassFields t={t} name={name} grade={grade} setName={setName} setGrade={setGrade} />
        <Button type="submit" variant="outline" disabled={busy}>
          {t.rename}
        </Button>
      </form>
      <Button variant="outline" onClick={toggleArchive} disabled={busy} data-testid="class-archive">
        {archived ? <ArchiveRestore aria-hidden /> : <Archive aria-hidden />}
        {archived ? t.restore : t.archive}
      </Button>
      {message ? <StatePanel variant={message.ok ? "success" : "error"} title={message.text} /> : null}
    </section>
  );
}

/** Выбор классного руководителя из сотрудников школы. */
export function HomeroomForm({ t, orgId, classId, staff, current }: { t: T; orgId: string; classId: string; staff: { userId: string; name: string }[]; current: string | null }) {
  const router = useRouter();
  const [value, setValue] = useState(current ?? "");
  const [message, setMessage] = useState<Message>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    const response = await api("PUT", `/organizations/${orgId}/classes/${classId}/homeroom`, { userId: value || null });
    setBusy(false);
    setMessage(response.ok ? { ok: true, text: t.saved } : { ok: false, text: await classErrorText(response, t) });
    if (response.ok) router.refresh();
  }

  return (
    <form onSubmit={submit} className="space-y-2">
      <div className="flex flex-wrap items-end gap-2">
        <label className="grid min-w-56 flex-1 gap-1.5 text-sm font-medium">
          {t.homeroom}
          <select value={value} onChange={(e) => setValue(e.target.value)} className={fieldClass} data-testid="homeroom-select">
            <option value="">{t.noHomeroom}</option>
            {staff.map((s) => (
              <option key={s.userId} value={s.userId}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
        <Button type="submit" variant="outline" disabled={busy}>
          {t.assign}
        </Button>
      </div>
      {message ? <StatePanel variant={message.ok ? "success" : "error"} title={message.text} /> : null}
    </form>
  );
}

/** Личная ссылка и общий QR. Код, ссылка и QR показываются один раз — сразу после создания. */
export function ClassInviteForm({ t, orgId, classId, locale }: { t: T; orgId: string; classId: string; locale: string }) {
  const router = useRouter();
  const [created, setCreated] = useState<{ code: string; kind: string; expiresAt: string; link: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [message, setMessage] = useState<Message>(null);
  const [busy, setBusy] = useState(false);

  async function create(kind: "personal" | "shared") {
    setBusy(true);
    setMessage(null);
    const response = await api("POST", `/organizations/${orgId}/classes/${classId}/invites`, { kind });
    setBusy(false);
    if (response.ok) {
      const invite = (await response.json()) as { code: string; kind: string; expiresAt: string };
      setCreated({ ...invite, link: classJoinLink(window.location.origin, locale, invite.code) });
      setCopied(false);
      router.refresh();
    } else {
      setMessage({ ok: false, text: await classErrorText(response, t) });
    }
  }

  return (
    <section className="space-y-3 border border-border bg-card p-5" aria-labelledby="class-invite-title">
      <h2 id="class-invite-title" className="text-lg font-semibold">
        {t.invitesTitle}
      </h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-2">
          <Button onClick={() => create("personal")} disabled={busy} data-testid="invite-personal">
            <Link2 aria-hidden />
            {t.personal}
          </Button>
          <p className="text-sm text-muted-foreground">{t.personalHint}</p>
        </div>
        <div className="space-y-2">
          <Button variant="outline" onClick={() => create("shared")} disabled={busy} data-testid="invite-shared">
            <QrIcon aria-hidden />
            {t.shared}
          </Button>
          <p className="text-sm text-muted-foreground">{t.sharedHint}</p>
        </div>
      </div>
      {message ? <StatePanel variant="error" title={message.text} /> : null}
      {created ? (
        <div className="relative grid gap-4 border border-primary/40 bg-primary/5 p-4 pr-12 sm:grid-cols-[minmax(0,1fr)_auto]" role="status" data-testid="class-invite-created">
          <div className="min-w-0 space-y-2">
            <p className="text-sm">{created.kind === "shared" ? t.createdShared : t.createdPersonal}</p>
            <p className="font-mono text-2xl font-bold tracking-widest" data-testid="class-invite-code">
              {created.code}
            </p>
            <p className="text-sm text-muted-foreground">{fmt(t.expires, { date: formatDateTime(created.expiresAt, locale) })}</p>
            <div className="flex flex-wrap items-center gap-2">
              <code className="break-all text-xs">{created.link}</code>
              <Button
                size="sm"
                variant="outline"
                onClick={async () => {
                  await navigator.clipboard?.writeText(created.link);
                  setCopied(true);
                }}
              >
                {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
                {copied ? t.copied : t.copy}
              </Button>
            </div>
          </div>
          <QrCode value={created.link} label={t.qr} size={180} />
          <Button variant="ghost" size="icon" className="absolute right-2 top-2" aria-label={t.close} onClick={() => setCreated(null)}>
            <X aria-hidden />
          </Button>
        </div>
      ) : null}
    </section>
  );
}

export function ClassInviteList({ t, orgId, classId, locale, invites }: { t: T; orgId: string; classId: string; locale: string; invites: { id: string; kind: string; firstName?: string | null; lastName?: string | null; expiresAt: string }[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  if (invites.length === 0) return null;
  return (
    <ul className="divide-y divide-border border border-border bg-card" data-testid="class-invite-list">
      {invites.map((i) => (
        <li key={i.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 p-4">
          <span className="font-medium">{(t.kinds as Record<string, string>)[i.kind] ?? i.kind}</span>
          {i.lastName || i.firstName ? <span>{fmt(t.invitedName, { name: `${i.lastName ?? ""} ${i.firstName ?? ""}`.trim() })}</span> : null}
          <span className="text-sm text-muted-foreground">{fmt(t.expires, { date: formatDateTime(i.expiresAt, locale) })}</span>
          <Button
            variant="ghost"
            size="sm"
            className="ml-auto"
            disabled={busy === i.id}
            onClick={async () => {
              setBusy(i.id);
              await api("DELETE", `/organizations/${orgId}/classes/${classId}/invites/${i.id}`);
              setBusy(null);
              router.refresh();
            }}
          >
            <X aria-hidden />
            {t.revoke}
          </Button>
        </li>
      ))}
    </ul>
  );
}

/** Заявки по общему QR: принять или отклонить. */
export function RequestList({ t, orgId, classId, requests }: { t: T; orgId: string; classId: string; requests: { id: string; firstName: string; lastName: string; login: string }[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<Message>(null);
  if (requests.length === 0) return <StatePanel variant="empty" title={t.noRequests} />;

  async function decide(id: string, action: "approve" | "reject") {
    setBusy(id);
    setMessage(null);
    const response = await api("POST", `/organizations/${orgId}/classes/${classId}/requests/${id}/${action}`, {});
    setBusy(null);
    if (response.ok) router.refresh();
    else setMessage({ ok: false, text: await classErrorText(response, t) });
  }

  return (
    <div className="space-y-2">
      <ul className="divide-y divide-border border border-border bg-card" data-testid="class-requests">
        {requests.map((r) => (
          <li key={r.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 p-4">
            <span className="font-medium">{`${r.lastName} ${r.firstName}`.trim()}</span>
            <span className="text-sm text-muted-foreground">{fmt(t.login, { login: r.login })}</span>
            <span className="ml-auto flex gap-2">
              <Button size="sm" onClick={() => decide(r.id, "approve")} disabled={busy === r.id} data-testid="request-approve">
                <Check aria-hidden />
                {t.approve}
              </Button>
              <Button size="sm" variant="outline" onClick={() => decide(r.id, "reject")} disabled={busy === r.id}>
                <X aria-hidden />
                {t.reject}
              </Button>
            </span>
          </li>
        ))}
      </ul>
      {message ? <StatePanel variant="error" title={message.text} /> : null}
    </div>
  );
}

type StudentRow = { userId: string; firstName: string; lastName: string; login: string };

/** Ученики класса: временный пароль, убрать, перевод (если управляет классами). */
export function StudentList({ t, orgId, classId, students, moveTargets }: { t: T; orgId: string; classId: string; students: StudentRow[]; moveTargets: { id: string; name: string }[] | null }) {
  if (students.length === 0) return <StatePanel variant="empty" title={t.noStudents} />;
  return (
    <ul className="divide-y divide-border border border-border bg-card" data-testid="class-students">
      {students.map((s) => (
        <StudentItem key={s.userId} t={t} orgId={orgId} classId={classId} student={s} moveTargets={moveTargets} />
      ))}
    </ul>
  );
}

function StudentItem({ t, orgId, classId, student, moveTargets }: { t: T; orgId: string; classId: string; student: StudentRow; moveTargets: { id: string; name: string }[] | null }) {
  const router = useRouter();
  const [target, setTarget] = useState("");
  const [message, setMessage] = useState<Message>(null);
  const [busy, setBusy] = useState(false);
  const name = `${student.lastName} ${student.firstName}`.trim();
  const base = `/organizations/${orgId}/classes/${classId}/students/${student.userId}`;

  async function resetPassword() {
    if (!window.confirm(fmt(t.resetConfirm, { name }))) return;
    setBusy(true);
    const response = await api("POST", `${base}/password`, {});
    setBusy(false);
    if (response.ok) {
      const { password } = (await response.json()) as { password: string };
      setMessage({ ok: true, text: fmt(t.tempPassword, { name, password }) });
    } else {
      setMessage({ ok: false, text: await classErrorText(response, t) });
    }
  }

  async function remove() {
    if (!window.confirm(fmt(t.removeConfirm, { name }))) return;
    setBusy(true);
    const response = await api("DELETE", base);
    setBusy(false);
    if (response.ok) router.refresh();
    else setMessage({ ok: false, text: await classErrorText(response, t) });
  }

  async function move(e: FormEvent) {
    e.preventDefault();
    if (!target) return;
    setBusy(true);
    const response = await api("POST", `${base}/move`, { toClassId: target });
    setBusy(false);
    if (response.ok) router.refresh();
    else setMessage({ ok: false, text: await classErrorText(response, t) });
  }

  return (
    <li className="space-y-2 p-4" data-testid="class-student">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <p className="font-medium">{name}</p>
        <span className="font-mono text-sm text-muted-foreground">{student.login}</span>
        <span className="ml-auto flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={resetPassword} disabled={busy} data-testid="student-reset">
            <KeyRound aria-hidden />
            {t.resetPassword}
          </Button>
          <Button size="sm" variant="ghost" onClick={remove} disabled={busy}>
            <Trash2 aria-hidden />
            {t.removeStudent}
          </Button>
        </span>
      </div>
      {moveTargets && moveTargets.length > 0 ? (
        <form onSubmit={move} className="flex flex-wrap items-end gap-2">
          <label className="grid w-48 gap-1 text-sm">
            {t.move}
            <select value={target} onChange={(e) => setTarget(e.target.value)} className={fieldClass}>
              <option value="">—</option>
              {moveTargets.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <Button type="submit" size="sm" variant="outline" disabled={busy || !target}>
            {t.moveSubmit}
          </Button>
        </form>
      ) : null}
      {message ? (
        <div role="status" data-testid={message.ok ? "temp-password" : undefined}>
          <StatePanel variant={message.ok ? "success" : "error"} title={message.text} />
        </div>
      ) : null}
    </li>
  );
}
