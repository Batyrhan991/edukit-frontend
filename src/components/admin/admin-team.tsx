"use client";

import { useRouter } from "next/navigation";
import { useId, useState, type FormEvent } from "react";
import { StatePanel } from "@/components/state-panel";
import { Button } from "@/components/ui/button";
import type { Dictionary } from "@/i18n/dictionaries";
import { api, readProblem, type Schemas } from "@/lib/api/browser";
import { fmt } from "@/lib/format";

/** Администраторы (ADR-0096): главный назначает учителя по почте и снимает. Права проверяет сервер. */
export function AdminTeam({ t, admins }: { t: Dictionary["admin"]["team"]; admins: Schemas["AdminMemberResponse"][] }) {
  const router = useRouter();
  const id = useId();
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  async function run(request: Promise<Response>, done: string | null) {
    setBusy(true);
    setMessage(null);
    const response = await request;
    setBusy(false);
    if (!response.ok) {
      const { code } = await readProblem(response);
      setMessage({ ok: false, text: (t.errors as Record<string, string>)[code ?? ""] ?? t.errors.failed });
      return;
    }
    setMessage(done ? { ok: true, text: done } : null);
    setEmail("");
    router.refresh();
  }

  return (
    <section aria-labelledby="team-title" data-testid="admin-team">
      <h2 id="team-title" className="text-xl font-semibold">
        {t.title}
      </h2>
      <p className="mt-1 max-w-prose text-sm text-muted-foreground">{t.hint}</p>
      <ul className="mt-4 divide-y divide-border border border-border bg-card">
        {admins.map((a) => (
          <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5">
            <span className="min-w-0 break-words">
              {a.name} <span className="text-sm text-muted-foreground">{a.email}</span>
              {a.mfa ? null : <span className="block text-sm text-warning">{t.noMfa}</span>}
            </span>
            {a.chief ? (
              <span className="text-sm text-muted-foreground">{t.chief}</span>
            ) : (
              <Button
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() => {
                  if (window.confirm(fmt(t.removeConfirm, { name: a.name }))) void run(api("DELETE", `/admin/admins/${a.id}`), null);
                }}
              >
                {t.removeAction}
              </Button>
            )}
          </li>
        ))}
      </ul>
      <form
        className="mt-4 flex flex-wrap items-end gap-2"
        onSubmit={(event: FormEvent) => {
          event.preventDefault();
          void run(api("POST", "/admin/admins", { email: email.trim() }), t.added);
        }}
      >
        <div className="min-w-0 flex-1 basis-64 space-y-1">
          <label htmlFor={id} className="text-sm font-medium">
            {t.email}
          </label>
          <input
            id={id}
            type="email"
            required
            maxLength={256}
            autoComplete="off"
            className="h-10 w-full rounded-sm border border-input bg-card px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>
        <Button type="submit" className="h-10" disabled={busy}>
          {t.add}
        </Button>
      </form>
      {message ? (
        message.ok ? (
          <p role="status" className="mt-2 text-sm text-success">
            {message.text}
          </p>
        ) : (
          <div className="mt-2">
            <StatePanel variant="error" title={message.text} />
          </div>
        )
      ) : null}
    </section>
  );
}
