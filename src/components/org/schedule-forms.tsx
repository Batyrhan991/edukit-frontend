"use client";

import { Plus, Save, Trash2, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent, type ReactNode } from "react";
import { StatePanel } from "@/components/state-panel";
import { Button } from "@/components/ui/button";
import type { Dictionary } from "@/i18n/dictionaries";
import { api } from "@/lib/api/browser";
import { fmt } from "@/lib/format";
import { DAYS, MAX_LESSONS, lessonAt, nextBell, periodPreset, renumber, type BellDraft, type PeriodDraft, type PeriodKind } from "@/lib/schedule";

type T = Dictionary["schedule"];
type Message = { ok: boolean; text: string } | null;
type Named = { id: string; name: string };
type Conflict = { kind: string; className: string; subjectName: string; number: number | string };

const fieldClass =
  "h-10 w-full rounded-sm border border-input bg-card px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm";

/** Текст ошибки по коду `schedule.*`; 400 без кода — подсказка формы (`invalid`). */
async function errorText(response: Response, t: T, invalid?: "periods" | "bells"): Promise<{ text: string; conflicts: Conflict[] }> {
  const errors = t.errors as Record<string, string>;
  let body: { code?: string; conflicts?: Conflict[] } = {};
  try {
    body = (await response.json()) as typeof body;
  } catch {
    // тело не JSON — общий текст
  }
  const text = body.code && errors[body.code] ? errors[body.code] : response.status === 403 ? errors.forbidden : response.status === 400 && invalid ? errors[invalid] : errors.failed;
  return { text, conflicts: body.conflicts ?? [] };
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

function Panel({ id, title, hint, children }: { id: string; title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="space-y-3 border border-border bg-card p-5" aria-labelledby={id}>
      <div>
        <h3 id={id} className="font-semibold">
          {title}
        </h3>
        {hint ? <p className="text-sm text-muted-foreground">{hint}</p> : null}
      </div>
      {children}
    </section>
  );
}

/** Сохранение целого списка (периоды, звонки) с сообщением. */
function useSave(t: T) {
  const router = useRouter();
  const [message, setMessage] = useState<Message>(null);
  const [busy, setBusy] = useState(false);
  async function run(method: "POST" | "PUT" | "DELETE", path: string, body?: unknown, invalid?: "periods" | "bells", savedText = true): Promise<boolean> {
    setBusy(true);
    setMessage(null);
    const response = await api(method, path, body);
    setBusy(false);
    if (response.ok) {
      if (savedText) setMessage({ ok: true, text: t.saved });
      router.refresh();
      return true;
    }
    setMessage({ ok: false, text: (await errorText(response, t, invalid)).text });
    return false;
  }
  return { message, busy, run };
}

export function PeriodsForm({ t, orgId, initial, year, canEdit }: { t: T; orgId: string; initial: PeriodDraft[]; year: number; canEdit: boolean }) {
  const [rows, setRows] = useState(initial);
  const { message, busy, run } = useSave(t);
  const names: Record<PeriodKind, string> = { quarters: t.quarterName, trimesters: t.trimesterName, semesters: t.semesterName };
  const set = (i: number, patch: Partial<PeriodDraft>) => setRows(rows.map((r, k) => (k === i ? { ...r, ...patch } : r)));

  return (
    <Panel id="periods-title" title={t.periodsTitle} hint={canEdit ? t.periodsHint : undefined}>
      {canEdit ? (
        <div className="flex flex-wrap gap-2" role="group" aria-label={t.periodsHint}>
          {(["quarters", "trimesters", "semesters"] as const).map((kind) => (
            <Button key={kind} type="button" variant="outline" size="sm" onClick={() => setRows(periodPreset(kind, year, (n) => fmt(names[kind], { n: String(n) })))} data-testid={`preset-${kind}`}>
              {t[kind]}
            </Button>
          ))}
        </div>
      ) : null}
      {rows.length === 0 ? <p className="text-sm text-muted-foreground">{t.noPeriods}</p> : null}
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          void run("PUT", `/organizations/${orgId}/schedule/periods`, rows, "periods");
        }}
      >
        <ul className="space-y-2">
          {rows.map((r, i) => (
            <li key={i} className="flex flex-wrap items-end gap-2">
              <label className="grid min-w-40 flex-1 gap-1 text-sm font-medium">
                {t.periodName}
                <input className={fieldClass} value={r.name} maxLength={40} required disabled={!canEdit} onChange={(e) => set(i, { name: e.target.value })} />
              </label>
              <label className="grid w-40 gap-1 text-sm font-medium">
                {t.startsOn}
                <input type="date" className={fieldClass} value={r.startsOn} required disabled={!canEdit} onChange={(e) => set(i, { startsOn: e.target.value })} />
              </label>
              <label className="grid w-40 gap-1 text-sm font-medium">
                {t.endsOn}
                <input type="date" className={fieldClass} value={r.endsOn} required disabled={!canEdit} onChange={(e) => set(i, { endsOn: e.target.value })} />
              </label>
              {canEdit ? (
                <Button type="button" variant="ghost" size="icon" aria-label={`${t.remove}: ${r.name}`} onClick={() => setRows(rows.filter((_, k) => k !== i))}>
                  <X aria-hidden />
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
        {canEdit ? (
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" disabled={rows.length >= 12} onClick={() => setRows([...rows, { name: "", startsOn: rows.at(-1)?.endsOn ?? "", endsOn: "" }])}>
              <Plus aria-hidden />
              {t.addPeriod}
            </Button>
            <Button type="submit" disabled={busy} data-testid="periods-save">
              <Save aria-hidden />
              {t.save}
            </Button>
          </div>
        ) : null}
        <Feedback message={message} />
      </form>
    </Panel>
  );
}

export function BellsForm({ t, orgId, initial, canEdit }: { t: T; orgId: string; initial: BellDraft[]; canEdit: boolean }) {
  const [rows, setRows] = useState(initial);
  const [shift, setShift] = useState(1);
  const { message, busy, run } = useSave(t);
  const own = rows.filter((b) => b.shift === shift);
  const update = (b: BellDraft, patch: Partial<BellDraft>) => setRows(rows.map((r) => (r === b ? { ...r, ...patch } : r)));

  return (
    <Panel id="bells-title" title={t.bellsTitle}>
      <div className="flex gap-2" role="group" aria-label={t.shift}>
        {[1, 2].map((s) => (
          <Button key={s} type="button" size="sm" variant={s === shift ? "default" : "outline"} aria-pressed={s === shift} onClick={() => setShift(s)}>
            {fmt(t.shiftN, { n: String(s) })}
          </Button>
        ))}
      </div>
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          void run("PUT", `/organizations/${orgId}/schedule/bells`, rows, "bells");
        }}
      >
        {own.length === 0 ? <p className="text-sm text-muted-foreground">{t.noBells}</p> : null}
        <ol className="space-y-2">
          {own.map((b) => (
            <li key={`${b.shift}-${b.number}`} className="flex flex-wrap items-end gap-2">
              <span className="w-20 pb-2 text-sm font-medium">{fmt(t.lessonN, { n: String(b.number) })}</span>
              <label className="grid w-32 gap-1 text-sm font-medium">
                {t.startsAt}
                <input type="time" className={fieldClass} value={b.startsAt} required disabled={!canEdit} onChange={(e) => update(b, { startsAt: e.target.value })} />
              </label>
              <label className="grid w-32 gap-1 text-sm font-medium">
                {t.endsAt}
                <input type="time" className={fieldClass} value={b.endsAt} required disabled={!canEdit} onChange={(e) => update(b, { endsAt: e.target.value })} />
              </label>
              {canEdit ? (
                <Button type="button" variant="ghost" size="icon" aria-label={`${t.remove}: ${fmt(t.lessonN, { n: String(b.number) })}`} onClick={() => setRows(renumber(rows.filter((r) => r !== b)))}>
                  <X aria-hidden />
                </Button>
              ) : null}
            </li>
          ))}
        </ol>
        {canEdit ? (
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" disabled={own.length >= MAX_LESSONS} onClick={() => setRows([...rows, nextBell(rows, shift)])} data-testid="bell-add">
              <Plus aria-hidden />
              {t.addBell}
            </Button>
            <Button type="submit" disabled={busy} data-testid="bells-save">
              <Save aria-hidden />
              {t.save}
            </Button>
          </div>
        ) : null}
        <Feedback message={message} />
      </form>
    </Panel>
  );
}

/** Кабинеты и предметы: короткие списки «название + удалить»; у предмета — спецкабинет. */
export function CatalogForm({ t, orgId, kind, items, rooms, canEdit }: { t: T; orgId: string; kind: "rooms" | "subjects"; items: (Named & { roomId?: string | null })[]; rooms: Named[]; canEdit: boolean }) {
  const [name, setName] = useState("");
  const [roomId, setRoomId] = useState("");
  const { message, busy, run } = useSave(t);
  const isRooms = kind === "rooms";
  const roomName = (id?: string | null) => rooms.find((r) => r.id === id)?.name;

  async function add(e: FormEvent) {
    e.preventDefault();
    const body = isRooms ? { name: name.trim() } : { name: name.trim(), roomId: roomId || null };
    if (await run("POST", `/organizations/${orgId}/schedule/${kind}`, body, undefined, false)) setName("");
  }

  return (
    <Panel id={`${kind}-title`} title={isRooms ? t.roomsTitle : t.subjectsTitle}>
      {items.length === 0 ? (
        <p className="text-sm text-muted-foreground">{isRooms ? t.noRooms : t.noSubjects}</p>
      ) : (
        <ul className="divide-y divide-border border border-border" data-testid={`${kind}-list`}>
          {items.map((item) => (
            <li key={item.id} className="flex min-h-11 items-center gap-3 px-3 py-1.5">
              <span className="font-medium">{item.name}</span>
              {!isRooms && item.roomId ? <span className="text-sm text-muted-foreground">{`${t.specRoom}: ${roomName(item.roomId) ?? "—"}`}</span> : null}
              {canEdit ? (
                <Button type="button" variant="ghost" size="icon" className="ml-auto" disabled={busy} aria-label={`${t.delete}: ${item.name}`} onClick={() => void run("DELETE", `/organizations/${orgId}/schedule/${kind}/${item.id}`, undefined, undefined, false)}>
                  <Trash2 aria-hidden />
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      {canEdit ? (
        <form onSubmit={add} className="flex flex-wrap items-end gap-2">
          <label className="grid min-w-40 flex-1 gap-1 text-sm font-medium">
            {isRooms ? t.roomName : t.subjectName}
            <input className={fieldClass} value={name} required maxLength={isRooms ? 40 : 60} placeholder={isRooms ? t.roomPlaceholder : t.subjectPlaceholder} onChange={(e) => setName(e.target.value)} data-testid={`${kind}-name`} />
          </label>
          {!isRooms ? (
            <label className="grid w-44 gap-1 text-sm font-medium">
              {t.specRoom}
              <select className={fieldClass} value={roomId} onChange={(e) => setRoomId(e.target.value)}>
                <option value="">{t.anyRoom}</option>
                {rooms.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          <Button type="submit" disabled={busy} data-testid={`${kind}-add`}>
            <Plus aria-hidden />
            {t.add}
          </Button>
        </form>
      ) : null}
      <Feedback message={message} />
    </Panel>
  );
}

type Load = { id: string; className: string; subjectName: string; teacherName: string; hoursPerWeek: number | string; placed: number | string };

export function LoadForm({ t, orgId, classes, subjects, teachers }: { t: T; orgId: string; classes: Named[]; subjects: Named[]; teachers: Named[] }) {
  const [classId, setClassId] = useState(classes[0]?.id ?? "");
  const [subjectId, setSubjectId] = useState(subjects[0]?.id ?? "");
  const [teacherId, setTeacherId] = useState(teachers[0]?.id ?? "");
  const [hours, setHours] = useState(2);
  const { message, busy, run } = useSave(t);
  if (classes.length === 0 || subjects.length === 0 || teachers.length === 0) return <p className="text-sm text-muted-foreground">{t.needSettings}</p>;

  const select = (label: string, value: string, set: (v: string) => void, options: Named[], testId: string) => (
    <label className="grid min-w-36 flex-1 gap-1 text-sm font-medium">
      {label}
      <select className={fieldClass} value={value} onChange={(e) => set(e.target.value)} data-testid={testId}>
        {options.map((o) => (
          <option key={o.id} value={o.id}>
            {o.name}
          </option>
        ))}
      </select>
    </label>
  );
  return (
    <form
      className="space-y-2"
      onSubmit={(e) => {
        e.preventDefault();
        void run("POST", `/organizations/${orgId}/schedule/assignments`, { classId, subjectId, teacherId, hoursPerWeek: hours }, undefined, false);
      }}
    >
      <div className="flex flex-wrap items-end gap-2">
        {select(t.class, classId, setClassId, classes, "load-class")}
        {select(t.subject, subjectId, setSubjectId, subjects, "load-subject")}
        {select(t.teacher, teacherId, setTeacherId, teachers, "load-teacher")}
        <label className="grid w-28 gap-1 text-sm font-medium">
          {t.hours}
          <input type="number" min={1} max={12} className={fieldClass} value={hours} onChange={(e) => setHours(Number(e.target.value))} data-testid="load-hours" />
        </label>
        <Button type="submit" disabled={busy} data-testid="load-add">
          <Plus aria-hidden />
          {t.add}
        </Button>
      </div>
      <Feedback message={message} />
    </form>
  );
}

export function LoadRow({ t, orgId, load, canEdit }: { t: T; orgId: string; load: Load; canEdit: boolean }) {
  const [hours, setHours] = useState(Number(load.hoursPerWeek));
  const { message, busy, run } = useSave(t);
  return (
    <li className="space-y-1 px-3 py-2">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="font-medium">{load.className}</span>
        <span>{load.subjectName}</span>
        <span className="text-sm text-muted-foreground">{load.teacherName}</span>
        <span className="ml-auto text-sm">{fmt(t.placed, { placed: String(load.placed), hours: String(load.hoursPerWeek) })}</span>
        {canEdit ? (
          <span className="flex items-center gap-1">
            <input type="number" min={1} max={12} aria-label={t.hours} className={fieldClass.replace("w-full", "w-20")} value={hours} onChange={(e) => setHours(Number(e.target.value))} />
            <Button type="button" variant="outline" size="icon" disabled={busy || hours === Number(load.hoursPerWeek)} aria-label={t.save} onClick={() => void run("PUT", `/organizations/${orgId}/schedule/assignments/${load.id}`, { hoursPerWeek: hours }, undefined, false)}>
              <Save aria-hidden />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              disabled={busy}
              aria-label={`${t.delete}: ${load.className}, ${load.subjectName}`}
              onClick={() => {
                if (window.confirm(t.deleteLoadConfirm)) void run("DELETE", `/organizations/${orgId}/schedule/assignments/${load.id}`, undefined, undefined, false);
              }}
            >
              <Trash2 aria-hidden />
            </Button>
          </span>
        ) : null}
      </div>
      <Feedback message={message} />
    </li>
  );
}

export function ShiftForm({ t, orgId, classId, shift }: { t: T; orgId: string; classId: string; shift: number }) {
  const { message, busy, run } = useSave(t);
  return (
    <div className="space-y-2">
      <label className="flex items-center gap-2 text-sm font-medium">
        {t.classShift}
        <select className={fieldClass.replace("w-full", "w-36")} value={shift} disabled={busy} onChange={(e) => void run("PUT", `/organizations/${orgId}/schedule/classes/${classId}/shift`, { shift: Number(e.target.value) }, undefined, false)} data-testid="class-shift">
          {[1, 2].map((s) => (
            <option key={s} value={s}>
              {fmt(t.shiftN, { n: String(s) })}
            </option>
          ))}
        </select>
      </label>
      <Feedback message={message} />
    </div>
  );
}

type Slot = { key: string; label: string; number: number; shift: number; time: string };
type GridLesson = { id: string; className: string; subjectName: string; teacherName: string; day: number | string; number: number | string; shift: number | string; roomName: string | null };
type Free = { id: string; subjectName: string; teacherName: string; subjectRoomId: string | null; left: number };

/** Сетка недели. Для класса — с постановкой уроков в свободные клетки; для учителя — только просмотр. */
export function WeekGrid({ t, orgId, owner, slots, lessons, free, rooms, canEdit, showClass }: { t: T; orgId: string; owner: string; slots: Slot[]; lessons: GridLesson[]; free: Free[]; rooms: Named[]; canEdit: boolean; showClass: boolean }) {
  const router = useRouter();
  const [picked, setCell] = useState<{ owner: string; day: number; number: number } | null>(null);
  // Выбор клетки относится к одному классу: при переходе к другому — сброшен.
  const cell = picked?.owner === owner ? picked : null;
  const [assignmentId, setAssignmentId] = useState("");
  const [roomId, setRoomId] = useState("");
  const [failure, setFailure] = useState<{ owner: string; text: string; conflicts: Conflict[] } | null>(null);
  const error = failure?.owner === owner ? failure : null;
  const setError = (e: { text: string; conflicts: Conflict[] } | null) => setFailure(e && { owner, ...e });
  const [busy, setBusy] = useState(false);
  const available = free.filter((f) => f.left > 0);
  const days = t.days as Record<string, string>;
  const conflictText = (c: Conflict) => fmt((t.conflicts as Record<string, string>)[c.kind] ?? t.errors["schedule.conflict"], { className: c.className, subject: c.subjectName, n: String(c.number) });

  function open(day: number, number: number) {
    const first = available[0];
    setCell({ owner, day, number });
    setAssignmentId(first?.id ?? "");
    setRoomId(first?.subjectRoomId ?? "");
    setError(null);
  }

  async function place(e: FormEvent) {
    e.preventDefault();
    if (!cell) return;
    setBusy(true);
    const response = await api("POST", `/organizations/${orgId}/schedule/lessons`, { assignmentId, day: cell.day, number: cell.number, roomId: roomId || null });
    setBusy(false);
    if (response.ok) {
      setCell(null);
      router.refresh();
    } else setError(await errorText(response, t));
  }

  async function remove(id: string) {
    if (!window.confirm(t.removeConfirm)) return;
    setBusy(true);
    const response = await api("DELETE", `/organizations/${orgId}/schedule/lessons/${id}`);
    setBusy(false);
    if (response.ok) router.refresh();
    else setError(await errorText(response, t));
  }

  if (slots.length === 0) return <StatePanel variant="empty" title={t.noSlots} />;
  return (
    <div className="space-y-3">
      <div className="overflow-x-auto border border-border">
        <table className="w-full min-w-[720px] table-fixed border-collapse text-sm" data-testid="week-grid">
          <thead>
            <tr className="bg-muted">
              <th scope="col" className="w-28 border-b border-border px-2 py-2 text-left font-medium" />
              {DAYS.map((d) => (
                <th key={d} scope="col" className="border-b border-l border-border px-2 py-2 text-left font-medium">
                  {days[String(d)]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {slots.map((s) => (
              <tr key={s.key}>
                <th scope="row" className="border-b border-border px-2 py-2 text-left align-top font-medium">
                  <span className="block">{s.label}</span>
                  <span className="block text-xs font-normal text-muted-foreground">{s.time}</span>
                </th>
                {DAYS.map((d) => {
                  const here = lessonAt(lessons, d, s.number).filter((l) => Number(l.shift) === s.shift);
                  const selected = cell?.day === d && cell.number === s.number;
                  return (
                    <td key={d} className={`h-16 border-b border-l border-border p-1 align-top ${selected ? "bg-accent" : ""}`}>
                      {here.map((l) => (
                        <div key={l.id} className="flex items-start gap-1 border-l-2 border-primary bg-primary/5 px-1.5 py-1" data-testid="grid-lesson">
                          <div className="min-w-0 flex-1">
                            <p className="truncate font-medium">{showClass ? `${l.className} · ${l.subjectName}` : l.subjectName}</p>
                            <p className="truncate text-xs text-muted-foreground">{[showClass ? null : l.teacherName, l.roomName].filter(Boolean).join(" · ")}</p>
                          </div>
                          {canEdit ? (
                            <button type="button" className="p-0.5 text-muted-foreground hover:text-destructive focus-visible:outline-2 focus-visible:outline-ring" disabled={busy} aria-label={`${t.removeLesson}: ${days[String(d)]}, ${s.label}`} onClick={() => void remove(l.id)}>
                              <X className="size-4" aria-hidden />
                            </button>
                          ) : null}
                        </div>
                      ))}
                      {here.length === 0 && canEdit ? (
                        <button
                          type="button"
                          className="flex size-full min-h-11 items-center justify-center text-muted-foreground hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
                          aria-label={`${t.place}: ${days[String(d)]}, ${s.label}`}
                          aria-pressed={selected}
                          onClick={() => open(d, s.number)}
                          data-testid={`cell-${d}-${s.number}`}
                        >
                          <Plus className="size-4" aria-hidden />
                        </button>
                      ) : null}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {cell ? (
        <form onSubmit={place} className="space-y-2 border border-border bg-card p-4" aria-label={t.place} data-testid="place-form">
          <p className="font-medium">{`${days[String(cell.day)]}, ${fmt(t.lessonN, { n: String(cell.number) })}`}</p>
          {available.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t.nothingLeft}</p>
          ) : (
            <div className="flex flex-wrap items-end gap-2">
              <label className="grid min-w-48 flex-1 gap-1 text-sm font-medium">
                {t.subject}
                <select
                  className={fieldClass}
                  value={assignmentId}
                  onChange={(e) => {
                    setAssignmentId(e.target.value);
                    setRoomId(available.find((f) => f.id === e.target.value)?.subjectRoomId ?? "");
                  }}
                  data-testid="place-assignment"
                >
                  {available.map((f) => (
                    <option key={f.id} value={f.id}>
                      {`${f.subjectName} — ${f.teacherName} (${f.left})`}
                    </option>
                  ))}
                </select>
              </label>
              <label className="grid w-44 gap-1 text-sm font-medium">
                {t.room}
                <select className={fieldClass} value={roomId} onChange={(e) => setRoomId(e.target.value)} data-testid="place-room">
                  <option value="">{t.noRoom}</option>
                  {rooms.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </label>
              <Button type="submit" disabled={busy || !assignmentId} data-testid="place-submit">
                <Plus aria-hidden />
                {t.place}
              </Button>
            </div>
          )}
          <Button type="button" variant="ghost" size="sm" onClick={() => setCell(null)}>
            {t.cancel}
          </Button>
        </form>
      ) : null}
      {error ? (
        <div role="alert" className="space-y-1 border border-destructive p-3 text-sm" data-testid="schedule-error">
          <p className="font-medium text-destructive">{error.text}</p>
          {error.conflicts.length > 0 ? (
            <ul className="list-disc pl-5">
              {error.conflicts.map((c, i) => (
                <li key={i}>{conflictText(c)}</li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}


type Proposal = {
  lessons: { assignmentId: string; classId: string; className: string; subjectName: string; teacherName: string; day: number | string; number: number | string; roomName: string | null }[];
  unplaced: { assignmentId: string; className: string; subjectName: string; teacherName: string; hours: number | string }[];
};

/** Автоподбор (ADR-0087): предложение показывается, записывается только по «Применить» — целиком. */
export function AutoPanel({ t, orgId }: { t: T; orgId: string }) {
  const router = useRouter();
  const [days, setDays] = useState(5);
  const [proposal, setProposal] = useState<Proposal | null>(null);
  const [message, setMessage] = useState<Message>(null);
  const [busy, setBusy] = useState(false);
  const dayNames = t.days as Record<string, string>;

  async function propose() {
    setBusy(true);
    setMessage(null);
    const response = await api("POST", `/organizations/${orgId}/schedule/auto`, { days });
    setBusy(false);
    if (response.ok) setProposal((await response.json()) as Proposal);
    else setMessage({ ok: false, text: (await errorText(response, t)).text });
  }

  async function apply() {
    if (!proposal) return;
    setBusy(true);
    const body = proposal.lessons.map((l) => ({ assignmentId: l.assignmentId, day: Number(l.day), number: Number(l.number) }));
    const response = await api("POST", `/organizations/${orgId}/schedule/auto/apply`, body);
    setBusy(false);
    setProposal(null);
    if (response.ok) {
      setMessage({ ok: true, text: fmt(t.autoApplied, { count: String(body.length) }) });
      router.refresh();
    } else setMessage({ ok: false, text: (await errorText(response, t)).text });
  }

  const byClass = proposal ? Map.groupBy(proposal.lessons, (l) => l.className) : null;
  return (
    <Panel id="auto-title" title={t.autoTitle} hint={t.autoHint}>
      <div className="flex flex-wrap items-end gap-2">
        <label className="grid w-48 gap-1 text-sm font-medium">
          {t.workDays}
          <select className={fieldClass} value={days} onChange={(e) => setDays(Number(e.target.value))} data-testid="auto-days">
            <option value={5}>5</option>
            <option value={6}>6</option>
          </select>
        </label>
        <Button type="button" disabled={busy} onClick={() => void propose()} data-testid="auto-run">
          {busy && !proposal ? t.autoRunning : t.autoRun}
        </Button>
      </div>
      {proposal ? (
        <div className="space-y-3" data-testid="auto-proposal">
          <p className="font-medium">{proposal.lessons.length > 0 ? fmt(t.autoResult, { count: String(proposal.lessons.length) }) : t.autoNothing}</p>
          {byClass && byClass.size > 0 ? (
            <ul className="divide-y divide-border border border-border">
              {[...byClass].map(([className, items]) => (
                <li key={className}>
                  <details>
                    <summary className="cursor-pointer px-3 py-2 text-sm">
                      <span className="font-medium">{className}</span> · {items.length}
                    </summary>
                    <ul className="space-y-0.5 px-3 pb-2 text-sm text-muted-foreground">
                      {items.map((l, i) => (
                        <li key={i}>{[`${dayNames[String(l.day)]}, ${fmt(t.lessonN, { n: String(l.number) })}`, l.subjectName, l.teacherName, l.roomName].filter(Boolean).join(" · ")}</li>
                      ))}
                    </ul>
                  </details>
                </li>
              ))}
            </ul>
          ) : null}
          {proposal.unplaced.length > 0 ? (
            <div role="alert" className="space-y-1 border border-warning p-3 text-sm" data-testid="auto-unplaced">
              <p className="font-medium">{t.autoUnplaced}</p>
              <ul className="list-disc pl-5">
                {proposal.unplaced.map((u) => (
                  <li key={u.assignmentId}>{fmt(t.autoUnplacedItem, { className: u.className, subject: u.subjectName, teacher: u.teacherName, hours: String(u.hours) })}</li>
                ))}
              </ul>
              <p className="text-muted-foreground">{t.autoUnplacedHint}</p>
            </div>
          ) : null}
          <div className="flex flex-wrap gap-2">
            {proposal.lessons.length > 0 ? (
              <Button type="button" disabled={busy} onClick={() => void apply()} data-testid="auto-apply">
                <Save aria-hidden />
                {t.autoApply}
              </Button>
            ) : null}
            <Button type="button" variant="outline" disabled={busy} onClick={() => setProposal(null)}>
              {t.autoDiscard}
            </Button>
          </div>
        </div>
      ) : null}
      <Feedback message={message} />
    </Panel>
  );
}

type Block = { day: number; startsAt: string; endsAt: string; whole: boolean };

/** «Не может» учителя: весь день или промежуток. Сохраняется список выбранного учителя целиком. */
export function UnavailabilityForm({ t, orgId, teachers, initial }: { t: T; orgId: string; teachers: Named[]; initial: { teacherId: string; day: number | string; startsAt: string | null; endsAt: string | null }[] }) {
  const toBlocks = (id: string): Block[] =>
    initial.filter((u) => u.teacherId === id).map((u) => ({ day: Number(u.day), startsAt: u.startsAt?.slice(0, 5) ?? "", endsAt: u.endsAt?.slice(0, 5) ?? "", whole: u.startsAt === null }));
  const [teacherId, setTeacherId] = useState(teachers[0]?.id ?? "");
  const [rows, setRows] = useState<Block[]>(() => toBlocks(teachers[0]?.id ?? ""));
  const { message, busy, run } = useSave(t);
  const dayNames = t.days as Record<string, string>;
  const set = (i: number, patch: Partial<Block>) => setRows(rows.map((r, k) => (k === i ? { ...r, ...patch } : r)));
  if (teachers.length === 0) return null;

  return (
    <Panel id="unavailable-title" title={t.unavailableTitle} hint={t.unavailableHint}>
      <label className="grid gap-1 text-sm font-medium">
        {t.teacher}
        <select
          className={fieldClass}
          value={teacherId}
          onChange={(e) => {
            setTeacherId(e.target.value);
            setRows(toBlocks(e.target.value));
          }}
          data-testid="unavailable-teacher"
        >
          {teachers.map((o) => (
            <option key={o.id} value={o.id}>
              {o.name}
            </option>
          ))}
        </select>
      </label>
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          const body = rows.map((r) => (r.whole ? { day: r.day, startsAt: null, endsAt: null } : { day: r.day, startsAt: r.startsAt, endsAt: r.endsAt }));
          void run("PUT", `/organizations/${orgId}/schedule/teachers/${teacherId}/unavailability`, body);
        }}
      >
        {rows.length === 0 ? <p className="text-sm text-muted-foreground">{t.unavailableNone}</p> : null}
        <ul className="space-y-2">
          {rows.map((r, i) => (
            <li key={i} className="flex flex-wrap items-end gap-2">
              <label className="grid w-24 gap-1 text-sm font-medium">
                {t.day}
                <select className={fieldClass} value={r.day} onChange={(e) => set(i, { day: Number(e.target.value) })}>
                  {DAYS.map((d) => (
                    <option key={d} value={d}>
                      {dayNames[String(d)]}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex h-10 items-center gap-2 text-sm">
                <input type="checkbox" className="size-4 accent-primary" checked={r.whole} onChange={(e) => set(i, { whole: e.target.checked })} />
                {t.wholeDay}
              </label>
              {!r.whole ? (
                <>
                  <label className="grid w-28 gap-1 text-sm font-medium">
                    {t.from}
                    <input type="time" className={fieldClass} value={r.startsAt} required onChange={(e) => set(i, { startsAt: e.target.value })} />
                  </label>
                  <label className="grid w-28 gap-1 text-sm font-medium">
                    {t.to}
                    <input type="time" className={fieldClass} value={r.endsAt} required onChange={(e) => set(i, { endsAt: e.target.value })} />
                  </label>
                </>
              ) : null}
              <Button type="button" variant="ghost" size="icon" aria-label={`${t.remove}: ${dayNames[String(r.day)]}`} onClick={() => setRows(rows.filter((_, k) => k !== i))}>
                <X aria-hidden />
              </Button>
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" disabled={rows.length >= 20} onClick={() => setRows([...rows, { day: 1, startsAt: "", endsAt: "", whole: true }])} data-testid="unavailable-add">
            <Plus aria-hidden />
            {t.addUnavailable}
          </Button>
          <Button type="submit" disabled={busy} data-testid="unavailable-save">
            <Save aria-hidden />
            {t.save}
          </Button>
        </div>
        <Feedback message={message} />
      </form>
    </Panel>
  );
}
