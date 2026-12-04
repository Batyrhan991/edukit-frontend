"use client";

import { Pencil, Play, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import type { Dictionary } from "@/i18n/dictionaries";
import type { Locale } from "@/i18n/config";
import { api } from "@/lib/api/browser";
import { fmt } from "@/lib/format";

type T = Dictionary["games"];

/**
 * Открыть комнату по игре: настройки (гости по PIN — по умолчанию, решение владельца 03.12.2026), затем экран учителя.
 * Лимит комнат и права проверяет сервер.
 */
export function StartRoom({ gameId, locale, t, beforeOpen, label }: { gameId: string; locale: Locale; t: T; beforeOpen?: () => Promise<boolean>; label?: string }) {
  const router = useRouter();
  const id = useId();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [options, setOptions] = useState({ guestsAllowed: true, shuffleQuestions: false, shuffleOptions: false, speedBonus: true, teamChoice: false });
  const [teams, setTeams] = useState(0);
  const r = t.room;

  async function start() {
    setBusy(true);
    setError(null);
    if (beforeOpen && !(await beforeOpen())) {
      setBusy(false);
      return;
    }
    const response = await api("POST", "/game-sessions", { gameId, ...options, teams, teamChoice: teams > 0 && options.teamChoice });
    if (response.ok) {
      const room = (await response.json()) as { id: string };
      router.push(`/${locale}/teacher/games/rooms/${room.id}`);
      return;
    }
    setBusy(false);
    const body = (await response.json().catch(() => ({}))) as { code?: string };
    setError(body.code === "game.session_limit" ? r.sessionLimit : r.openFailed);
  }

  const toggle = (key: keyof typeof options, text: string, hint?: string) => (
    <label className="flex items-start gap-2 text-sm">
      <input
        type="checkbox"
        className="mt-0.5 size-4 accent-primary"
        checked={options[key]}
        onChange={(e) => setOptions((o) => ({ ...o, [key]: e.target.checked }))}
      />
      <span>
        {text}
        {hint ? <span className="block text-xs text-muted-foreground">{hint}</span> : null}
      </span>
    </label>
  );

  if (!open) {
    return (
      <Button onClick={() => setOpen(true)} aria-expanded={false} aria-controls={id}>
        <Play aria-hidden />
        {label ?? t.start}
      </Button>
    );
  }

  return (
    <div id={id} className="w-full space-y-3 border border-border bg-card p-4 sm:w-80">
      <p className="font-semibold">{r.optionsTitle}</p>
      {toggle("guestsAllowed", r.guests, r.guestsHint)}
      {toggle("shuffleQuestions", r.shuffleQuestions)}
      {toggle("shuffleOptions", r.shuffleOptions)}
      {toggle("speedBonus", r.speedBonus, r.speedBonusHint)}
      <label className="block space-y-1 text-sm">
        <span className="block">{r.teamsLabel}</span>
        <select className="h-10 w-full rounded-sm border border-input bg-card px-3 outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50" value={teams} onChange={(e) => setTeams(Number(e.target.value))}>
          <option value={0}>{r.noTeams}</option>
          {[2, 3, 4].map((n) => (
            <option key={n} value={n}>
              {fmt(r.teamsCount, { n: String(n) })}
            </option>
          ))}
        </select>
      </label>
      {teams > 0 ? toggle("teamChoice", r.teamChoice, r.teamChoiceHint) : null}
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button onClick={start} disabled={busy}>
          <Play aria-hidden />
          {busy ? r.opening : r.open}
        </Button>
        <Button variant="outline" onClick={() => setOpen(false)} disabled={busy}>
          {r.cancel}
        </Button>
      </div>
    </div>
  );
}

/** Действия с игрой в списке: изменить, начать, удалить. После удаления список перечитывается с сервера. */
export function GameRowActions({ id, title, locale, t }: { id: string; title: string; locale: Locale; t: T }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);

  async function remove() {
    if (!window.confirm(fmt(t.deleteConfirm, { title }))) return;
    const response = await api("DELETE", `/games/${id}`);
    if (response.ok || response.status === 404) router.refresh();
    else setError(t.deleteFailed);
  }

  return (
    <div className="flex flex-col items-start gap-2 sm:items-end">
      <div className="flex flex-wrap items-start gap-2 sm:justify-end">
        <Button asChild variant="outline">
          <Link href={`/${locale}/teacher/games/${id}`}>
            <Pencil aria-hidden />
            {t.edit}
          </Link>
        </Button>
        <Button variant="ghost" size="icon-lg" onClick={remove} aria-label={`${t.delete}: ${title}`} title={t.delete}>
          <Trash2 aria-hidden />
        </Button>
        <StartRoom gameId={id} locale={locale} t={t} />
      </div>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}
