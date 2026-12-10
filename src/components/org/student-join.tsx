"use client";

import { Check, KeyRound, UserPlus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { classErrorText } from "@/components/org/class-forms";
import { StatePanel } from "@/components/state-panel";
import { Button } from "@/components/ui/button";
import type { Dictionary } from "@/i18n/dictionaries";
import { api } from "@/lib/api/browser";
import { fmt } from "@/lib/format";
import { isInviteCode, isStudentLogin, normalizeInviteCode, normalizeStudentLogin } from "@/lib/organizations";

type T = Dictionary["classes"];
type Preview = { schoolName: string; className: string; kind: string; firstName?: string | null; lastName?: string | null };
type Message = { ok: boolean; text: string } | null;

const fieldClass =
  "h-10 w-full rounded-sm border border-input bg-card px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm";

/**
 * Вступление ученика в класс (ADR-0084): код → «куда» → для гостя форма аккаунта без почты (логин и пароль задаёт
 * сам), для вошедшего ученика — кнопка «Вступить». Личный код зачисляет сразу, общий отправляет заявку.
 */
export function StudentJoin({ t, locale, initialCode, signedIn }: { t: T; locale: string; initialCode: string; signedIn: boolean }) {
  const router = useRouter();
  const j = t.join;
  const [code, setCode] = useState(initialCode);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [form, setForm] = useState({ firstName: "", lastName: "", login: "", password: "" });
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
    const response = await api("POST", "/classes/join/preview", { code: normalizeInviteCode(code) });
    setBusy(false);
    if (response.ok) {
      const found = (await response.json()) as Preview;
      setPreview(found);
      // Код из списка школы знает имя — ученик проверяет его и задаёт только логин и пароль.
      if (found.firstName || found.lastName) setForm((f) => ({ ...f, firstName: found.firstName ?? f.firstName, lastName: found.lastName ?? f.lastName }));
    }
    else setMessage({ ok: false, text: await classErrorText(response, t) });
  }

  async function done(response: Response) {
    setBusy(false);
    if (!response.ok) {
      setMessage({ ok: false, text: await classErrorText(response, t) });
      return;
    }

    const { status } = (await response.json()) as { status: string };
    setPreview(null);
    // Итог покажет кабинет ученика: туда же ведёт и обычный вход.
    router.push(`/${locale}/student?status=${status === "joined" ? "joined" : "requested"}`);
    router.refresh();
  }

  async function join() {
    setBusy(true);
    setMessage(null);
    await done(await api("POST", "/classes/join", { code: normalizeInviteCode(code) }));
  }

  async function register(e: FormEvent) {
    e.preventDefault();
    setMessage(null);
    if (!isStudentLogin(form.login)) {
      setMessage({ ok: false, text: t.errors.login });
      return;
    }

    setBusy(true);
    await done(
      await api("POST", "/classes/join/register", {
        code: normalizeInviteCode(code),
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim(),
        login: normalizeStudentLogin(form.login),
        password: form.password,
        locale,
      }),
    );
  }

  const field = (key: keyof typeof form) => ({
    value: form[key],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [key]: e.target.value }),
  });
  const next = `/${locale}/join${code ? `?code=${encodeURIComponent(normalizeInviteCode(code))}` : ""}`;

  return (
    <div className="space-y-4">
      <form onSubmit={check} className="flex flex-wrap items-end gap-2 border border-border bg-card p-5">
        <label className="grid min-w-56 flex-1 gap-1.5 text-sm font-medium">
          {j.code}
          <input
            value={code}
            onChange={(e) => setCode(e.target.value)}
            maxLength={16}
            autoComplete="off"
            spellCheck={false}
            className={`${fieldClass} font-mono uppercase tracking-widest`}
            data-testid="class-code"
          />
        </label>
        <Button type="submit" variant="outline" disabled={busy}>
          <KeyRound aria-hidden />
          {j.check}
        </Button>
      </form>

      {preview ? (
        <div className="space-y-4 border border-primary/40 bg-primary/5 p-5" data-testid="class-preview">
          <p role="status">{fmt(preview.kind === "shared" ? j.previewShared : j.previewPersonal, { school: preview.schoolName, class: preview.className })}</p>
          {signedIn ? (
            <Button onClick={join} disabled={busy} data-testid="class-join">
              <Check aria-hidden />
              {j.join}
            </Button>
          ) : (
            <form onSubmit={register} className="grid gap-3 sm:grid-cols-2" aria-labelledby="student-register-title">
              <div className="space-y-1 sm:col-span-2">
                <h2 id="student-register-title" className="text-lg font-semibold">
                  {j.registerTitle}
                </h2>
                <p className="text-sm text-muted-foreground">{j.registerHint}</p>
              </div>
              <label className="grid gap-1.5 text-sm font-medium">
                {j.firstName}
                <input {...field("firstName")} required maxLength={100} autoComplete="given-name" className={fieldClass} />
              </label>
              <label className="grid gap-1.5 text-sm font-medium">
                {j.lastName}
                <input {...field("lastName")} required maxLength={100} autoComplete="family-name" className={fieldClass} />
              </label>
              <label className="grid gap-1.5 text-sm font-medium">
                {j.login}
                <input
                  {...field("login")}
                  required
                  maxLength={32}
                  autoComplete="username"
                  autoCapitalize="none"
                  spellCheck={false}
                  aria-describedby="student-login-hint"
                  className={`${fieldClass} font-mono`}
                  data-testid="student-login"
                />
                <span id="student-login-hint" className="text-xs font-normal text-muted-foreground">
                  {j.loginHint}
                </span>
              </label>
              <label className="grid gap-1.5 text-sm font-medium">
                {j.password}
                <input
                  {...field("password")}
                  type="password"
                  required
                  minLength={10}
                  maxLength={128}
                  autoComplete="new-password"
                  aria-describedby="student-password-hint"
                  className={fieldClass}
                  data-testid="student-password"
                />
                <span id="student-password-hint" className="text-xs font-normal text-muted-foreground">
                  {j.passwordHint}
                </span>
              </label>
              <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
                <Button type="submit" disabled={busy} data-testid="student-register">
                  <UserPlus aria-hidden />
                  {j.submit}
                </Button>
                <span className="text-sm text-muted-foreground">
                  {j.haveAccount}{" "}
                  <Link className="text-primary underline-offset-4 hover:underline" href={`/${locale}/login?next=${encodeURIComponent(next)}`}>
                    {j.loginLink}
                  </Link>
                </span>
              </div>
            </form>
          )}
        </div>
      ) : null}

      {message ? <StatePanel variant={message.ok ? "success" : "error"} title={message.text} /> : null}
    </div>
  );
}
