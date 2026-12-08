"use client";

import { Check, Copy, KeyRound, Send, Trash2, UserPlus, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { QrCode } from "@/components/auth/qr-code";
import { StatePanel } from "@/components/state-panel";
import { Button } from "@/components/ui/button";
import type { Dictionary } from "@/i18n/dictionaries";
import { api } from "@/lib/api/browser";
import { fmt, formatDateTime } from "@/lib/format";
import { canInviteTeachers, DEPUTY_PERMISSIONS, inviteLink, isInviteCode, isValidBin, normalizeInviteCode } from "@/lib/organizations";

type T = Dictionary["org"];
type Message = { ok: boolean; text: string } | null;
type Member = { id: string; userId: string; firstName: string; lastName: string; email: string | null; role: string; permissions: string[] };
type Invite = { id: string; role: string; permissions: string[]; email: string | null; expiresAt: string };

const fieldClass =
  "h-10 w-full rounded-sm border border-input bg-card px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm";

/** Текст ошибки по коду сервера (`organization.*`); неизвестный — общий. */
async function errorText(response: Response, t: T): Promise<string> {
  const errors = t.errors as Record<string, string>;
  if (response.status === 403 && response.headers.get("content-type")?.includes("json") !== true) return errors.forbidden;
  try {
    const body = (await response.json()) as { code?: string; errors?: Record<string, string[]> };
    if (body.code && errors[body.code]) return errors[body.code];
    if (body.errors?.bin) return errors.bin;
  } catch {
    // тело не JSON — общий текст
  }

  return response.status === 403 ? errors.forbidden : errors.failed;
}

function roleName(t: T, role: string): string {
  return (t.roles as Record<string, string>)[role] ?? role;
}

/** Вступление по коду: сначала показываем, куда и кем, затем «Вступить». Код из ссылки-приглашения вписан заранее. */
export function JoinForm({ t, initialCode }: { t: T; initialCode: string }) {
  const router = useRouter();
  const [code, setCode] = useState(initialCode);
  const [preview, setPreview] = useState<{ organizationName: string; role: string } | null>(null);
  const [message, setMessage] = useState<Message>(null);
  const [busy, setBusy] = useState(false);

  async function check(e: FormEvent) {
    e.preventDefault();
    setMessage(null);
    setPreview(null);
    if (!isInviteCode(code)) {
      setMessage({ ok: false, text: t.errors.code });
      return;
    }

    setBusy(true);
    const response = await api("POST", "/organizations/join/preview", { code: normalizeInviteCode(code) });
    setBusy(false);
    if (response.ok) setPreview((await response.json()) as { organizationName: string; role: string });
    else setMessage({ ok: false, text: await errorText(response, t) });
  }

  async function join() {
    setBusy(true);
    const response = await api("POST", "/organizations/join", { code: normalizeInviteCode(code) });
    setBusy(false);
    setPreview(null);
    if (response.ok) {
      setMessage({ ok: true, text: t.joined });
      const { organizationId } = (await response.json()) as { organizationId: string };
      router.replace(`?org=${organizationId}`);
      router.refresh();
    } else {
      setMessage({ ok: false, text: await errorText(response, t) });
    }
  }

  return (
    <section className="space-y-3 border border-border bg-card p-5" aria-labelledby="join-title">
      <h2 id="join-title" className="text-lg font-semibold">
        {t.joinTitle}
      </h2>
      <p className="text-sm text-muted-foreground">{t.joinHint}</p>
      <form onSubmit={check} className="flex flex-wrap items-end gap-2">
        <label className="grid min-w-56 flex-1 gap-1.5 text-sm font-medium">
          {t.code}
          <input
            value={code}
            onChange={(e) => setCode(e.target.value)}
            maxLength={16}
            autoComplete="off"
            spellCheck={false}
            className={`${fieldClass} font-mono uppercase tracking-widest`}
            data-testid="join-code"
          />
        </label>
        <Button type="submit" variant="outline" disabled={busy}>
          <KeyRound aria-hidden />
          {t.check}
        </Button>
      </form>
      {preview ? (
        <div className="flex flex-wrap items-center gap-3 border border-primary/40 bg-primary/5 p-3" role="status">
          <p className="flex-1 text-sm">{fmt(t.preview, { name: preview.organizationName, role: roleName(t, preview.role) })}</p>
          <Button onClick={join} disabled={busy} data-testid="join-confirm">
            <Check aria-hidden />
            {t.join}
          </Button>
        </div>
      ) : null}
      {message ? <StatePanel variant={message.ok ? "success" : "error"} title={message.text} /> : null}
    </section>
  );
}

/** Заявка директора: название, БИН (проверка контрольной цифры сразу), юридический адрес. */
export function RequestForm({ t }: { t: T }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [bin, setBin] = useState("");
  const [address, setAddress] = useState("");
  const [message, setMessage] = useState<Message>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!isValidBin(bin.trim())) {
      setMessage({ ok: false, text: t.errors.bin });
      return;
    }

    setBusy(true);
    const response = await api("POST", "/organizations/requests", { name: name.trim(), bin: bin.trim(), legalAddress: address.trim() });
    setBusy(false);
    if (response.ok) {
      setMessage({ ok: true, text: t.sent });
      router.refresh();
    } else {
      setMessage({ ok: false, text: await errorText(response, t) });
    }
  }

  return (
    <section className="space-y-3 border border-border bg-card p-5" aria-labelledby="request-title">
      <h2 id="request-title" className="text-lg font-semibold">
        {t.requestTitle}
      </h2>
      <p className="text-sm text-muted-foreground">{t.requestHint}</p>
      <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1.5 text-sm font-medium sm:col-span-2">
          {t.name}
          <input value={name} onChange={(e) => setName(e.target.value)} required maxLength={200} className={fieldClass} />
        </label>
        <label className="grid gap-1.5 text-sm font-medium">
          {t.bin}
          <input
            value={bin}
            onChange={(e) => setBin(e.target.value.replace(/\D/g, ""))}
            required
            inputMode="numeric"
            maxLength={12}
            placeholder={t.binHint}
            className={`${fieldClass} font-mono`}
          />
        </label>
        <label className="grid gap-1.5 text-sm font-medium sm:col-span-2">
          {t.address}
          <input value={address} onChange={(e) => setAddress(e.target.value)} required maxLength={300} className={fieldClass} />
        </label>
        <div className="sm:col-span-2">
          <Button type="submit" disabled={busy}>
            <Send aria-hidden />
            {t.send}
          </Button>
        </div>
      </form>
      {message ? <StatePanel variant={message.ok ? "success" : "error"} title={message.text} /> : null}
    </section>
  );
}

function PermissionBoxes({ t, value, onChange, name }: { t: T; value: string[]; onChange: (v: string[]) => void; name: string }) {
  const labels = t.permissions as Record<string, string>;
  return (
    <fieldset className="grid gap-1.5">
      <legend className="sr-only">{t.deputyRights}</legend>
      {DEPUTY_PERMISSIONS.map((p) => (
        <label key={p} className="flex min-h-9 items-center gap-2 text-sm">
          <input
            type="checkbox"
            name={name}
            className="size-4 accent-primary"
            checked={value.includes(p)}
            onChange={(e) => onChange(e.target.checked ? [...value, p] : value.filter((x) => x !== p))}
          />
          {labels[p]}
        </label>
      ))}
    </fieldset>
  );
}

/** Сотрудники: список, галочки завуча (директор), «убрать» (директор; завуч с правом — учителей). */
export function StaffList({ t, orgId, me, members }: { t: T; orgId: string; me: { role: string; permissions: string[] }; members: Member[] }) {
  return (
    <ul className="divide-y divide-border border border-border bg-card" data-testid="staff-list">
      {members.map((m) => (
        <StaffRow key={m.id} t={t} orgId={orgId} me={me} member={m} />
      ))}
    </ul>
  );
}

function StaffRow({ t, orgId, me, member }: { t: T; orgId: string; me: { role: string; permissions: string[] }; member: Member }) {
  const router = useRouter();
  const [permissions, setPermissions] = useState(member.permissions);
  const [message, setMessage] = useState<Message>(null);
  const [busy, setBusy] = useState(false);
  const name = `${member.lastName} ${member.firstName}`.trim();
  const canRemove = member.role !== "director" && (me.role === "director" || (canInviteTeachers(me) && member.role === "teacher"));

  async function save() {
    setBusy(true);
    const response = await api("PUT", `/organizations/${orgId}/members/${member.id}/permissions`, { permissions });
    setBusy(false);
    setMessage(response.ok ? { ok: true, text: t.saved } : { ok: false, text: await errorText(response, t) });
  }

  async function remove() {
    if (!window.confirm(fmt(t.removeConfirm, { name }))) return;
    setBusy(true);
    const response = await api("DELETE", `/organizations/${orgId}/members/${member.id}`);
    setBusy(false);
    if (response.ok) router.refresh();
    else setMessage({ ok: false, text: await errorText(response, t) });
  }

  return (
    <li className="space-y-2 p-4" data-testid="staff-member">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <p className="font-medium">{name}</p>
        <span className="border border-border px-2 py-0.5 text-xs">{roleName(t, member.role)}</span>
        {member.email ? <span className="text-sm text-muted-foreground">{member.email}</span> : null}
        {canRemove ? (
          <Button variant="ghost" size="sm" className="ml-auto" onClick={remove} disabled={busy}>
            <Trash2 aria-hidden />
            {t.remove}
          </Button>
        ) : null}
      </div>
      {member.role === "deputy" && me.role === "director" ? (
        <div className="space-y-2 border-l-2 border-border pl-3">
          <p className="text-sm font-medium">{t.deputyRights}</p>
          <PermissionBoxes t={t} value={permissions} onChange={setPermissions} name={`perm-${member.id}`} />
          <Button size="sm" variant="outline" onClick={save} disabled={busy}>
            {t.save}
          </Button>
        </div>
      ) : null}
      {message ? <StatePanel variant={message.ok ? "success" : "error"} title={message.text} /> : null}
    </li>
  );
}

/** Новое приглашение: должность, почта по желанию, галочки завуча. Код, ссылка и QR показываются один раз. */
export function InviteForm({ t, orgId, locale, isDirector }: { t: T; orgId: string; locale: string; isDirector: boolean }) {
  const router = useRouter();
  const [role, setRole] = useState<"teacher" | "deputy">("teacher");
  const [email, setEmail] = useState("");
  const [permissions, setPermissions] = useState<string[]>([]);
  const [created, setCreated] = useState<{ code: string; expiresAt: string; link: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [message, setMessage] = useState<Message>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMessage(null);
    const response = await api("POST", `/organizations/${orgId}/invites`, { role, email: email.trim() || null, permissions: role === "deputy" ? permissions : null });
    setBusy(false);
    if (response.ok) {
      const invite = (await response.json()) as { code: string; expiresAt: string };
      setCreated({ ...invite, link: inviteLink(window.location.origin, locale, invite.code) });
      setCopied(false);
      router.refresh();
    } else {
      setMessage({ ok: false, text: await errorText(response, t) });
    }
  }

  const link = created?.link ?? "";

  return (
    <section className="space-y-3 border border-border bg-card p-5" aria-labelledby="invite-title">
      <h2 id="invite-title" className="text-lg font-semibold">
        {t.inviteTitle}
      </h2>
      <form onSubmit={submit} className="grid items-start gap-3 sm:grid-cols-2">
        <label className="grid gap-1.5 text-sm font-medium">
          {t.role}
          <select value={role} onChange={(e) => setRole(e.target.value as "teacher" | "deputy")} className={fieldClass} disabled={!isDirector}>
            <option value="teacher">{t.roles.teacher}</option>
            {isDirector ? <option value="deputy">{t.roles.deputy}</option> : null}
          </select>
        </label>
        <label className="grid gap-1.5 text-sm font-medium">
          {t.email}
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={256} className={fieldClass} aria-describedby="invite-email-hint" />
          <span id="invite-email-hint" className="text-xs font-normal text-muted-foreground">
            {t.emailHint}
          </span>
        </label>
        {role === "deputy" ? (
          <div className="sm:col-span-2">
            <p className="mb-1 text-sm font-medium">{t.deputyRights}</p>
            <PermissionBoxes t={t} value={permissions} onChange={setPermissions} name="invite-perm" />
          </div>
        ) : null}
        <div className="sm:col-span-2">
          <Button type="submit" disabled={busy}>
            <UserPlus aria-hidden />
            {t.create}
          </Button>
        </div>
      </form>
      {message ? <StatePanel variant="error" title={message.text} /> : null}
      {created ? (
        <div className="relative grid gap-4 border border-primary/40 bg-primary/5 p-4 pr-12 sm:grid-cols-[minmax(0,1fr)_auto]" role="status" data-testid="invite-created">
          <div className="min-w-0 space-y-2">
            <p className="text-sm">{t.created}</p>
            <p className="font-mono text-2xl font-bold tracking-widest" data-testid="invite-code">
              {created.code}
            </p>
            <p className="text-sm text-muted-foreground">{fmt(t.expires, { date: formatDateTime(created.expiresAt, locale) })}</p>
            {link ? (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-medium">{t.link}:</span>
                <code className="break-all text-xs">{link}</code>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={async () => {
                    await navigator.clipboard?.writeText(link);
                    setCopied(true);
                  }}
                >
                  {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
                  {copied ? t.copied : t.copy}
                </Button>
              </div>
            ) : null}
          </div>
          {link ? <QrCode value={link} label={t.qr} size={160} /> : null}
          <Button variant="ghost" size="icon" className="absolute right-2 top-2" aria-label={t.close} onClick={() => setCreated(null)}>
            <X aria-hidden />
          </Button>
        </div>
      ) : null}
    </section>
  );
}

/** Действующие приглашения (без кодов) с отзывом. */
export function InviteList({ t, orgId, locale, invites }: { t: T; orgId: string; locale: string; invites: Invite[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const labels = t.permissions as Record<string, string>;
  if (invites.length === 0) return <StatePanel variant="empty" title={t.noInvites} />;
  return (
    <ul className="divide-y divide-border border border-border bg-card" data-testid="invite-list">
      {invites.map((i) => (
        <li key={i.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 p-4">
          <span className="font-medium">{roleName(t, i.role)}</span>
          {i.email ? <span className="text-sm text-muted-foreground">{i.email}</span> : null}
          {i.permissions.length > 0 ? <span className="text-sm text-muted-foreground">{i.permissions.map((p) => labels[p] ?? p).join(", ")}</span> : null}
          <span className="text-sm text-muted-foreground">{fmt(t.expires, { date: formatDateTime(i.expiresAt, locale) })}</span>
          <Button
            variant="ghost"
            size="sm"
            className="ml-auto"
            disabled={busy === i.id}
            onClick={async () => {
              setBusy(i.id);
              await api("DELETE", `/organizations/${orgId}/invites/${i.id}`);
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
