"use client";

import { Check, X } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { LoadingPanel, StatePanel } from "@/components/state-panel";
import { Button } from "@/components/ui/button";
import type { Dictionary } from "@/i18n/dictionaries";
import type { Locale } from "@/i18n/config";
import { api } from "@/lib/api/browser";
import { fmt } from "@/lib/format";
import { useGameRoom, useNow } from "@/lib/game-room";
import { forgetToken, loadToken, secondsLeft, toggleChoice, type PlayerState } from "@/lib/games";
import { cn } from "@/lib/utils";

type T = Dictionary["games"]["play"];

const LETTERS = ["A", "B", "C", "D", "E", "F"];
const revisionOf = (s: PlayerState) => s.revision;
const serverTimeOf = (s: PlayerState) => s.serverTime;

/** Экран участника: токен из вкладки; без него — снова вход по PIN. */
export function PlayerRoom({ id, locale, t, loading }: { id: string; locale: Locale; t: T; loading: string }) {
  const [token, setToken] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    // sessionStorage доступен только в браузере — читаем после монтирования.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setToken(loadToken(id));
  }, [id]);

  if (token === undefined) return <LoadingPanel label={loading} />;
  if (token === null) return <Lost locale={locale} t={t} text={t.lost} />;
  return <Room id={id} token={token} locale={locale} t={t} loading={loading} />;
}

function Lost({ locale, t, text }: { locale: Locale; t: T; text: string }) {
  return (
    <StatePanel
      variant="error"
      title={text}
      action={
        <Button asChild>
          <Link href={`/${locale}/play`}>{t.again}</Link>
        </Button>
      }
    />
  );
}

function Room({ id, token, locale, t, loading }: { id: string; token: string; locale: Locale; t: T; loading: string }) {
  const headers = useMemo(() => ({ "X-Game-Token": token }), [token]);
  const fetchState = useCallback(async () => {
    const response = await api("GET", `/game-sessions/${id}/play`, undefined, headers);
    if (response.ok) return { ok: true as const, data: (await response.json()) as PlayerState };
    const problem = (await response.json().catch(() => ({}))) as { code?: string };
    return { ok: false as const, status: response.status, code: problem.code };
  }, [id, headers]);
  const { state, error, offset, apply } = useGameRoom<PlayerState>({
    fetchState,
    watch: { method: "WatchPlayer", args: [id, token] },
    revisionOf,
    serverTimeOf,
  });
  const [chosen, setChosen] = useState<{ index: number; values: number[] }>({ index: -1, values: [] });
  const [sending, setSending] = useState(false);
  const [late, setLate] = useState<number | null>(null);
  const asking = state?.state === "running" && state.phase === "question";
  const now = useNow(asking === true && state?.deadline !== null);

  useEffect(() => {
    if (error?.status === 401 || error?.status === 403) forgetToken(id);
  }, [error, id]);

  if (error?.status === 403) return <Lost locale={locale} t={t} text={t.kicked} />;
  if (error?.status === 401) return <Lost locale={locale} t={t} text={t.lost} />;
  if (!state) return <LoadingPanel label={loading} />;

  const q = state.question;
  const selection = chosen.index === state.questionIndex ? chosen.values : [];
  const answered = state.myAnswer !== null;
  const left = secondsLeft(state.deadline, now, offset);

  async function send() {
    if (!state || selection.length === 0) return;
    setSending(true);
    const response = await api("POST", `/game-sessions/${id}/answers`, { index: state.questionIndex, answer: selection }, headers);
    setSending(false);
    if (response.ok) apply((await response.json()) as PlayerState);
    else if (response.status === 409) setLate(state.questionIndex);
  }

  const header = (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3 text-sm">
      <span className="font-medium">{fmt(t.you, { name: state.nickname })}</span>
      <span className="font-mono">{fmt(t.score, { n: String(state.score) })}</span>
    </div>
  );

  if (state.state === "lobby") {
    return (
      <div className="space-y-6">
        {header}
        <StatePanel variant="success" title={t.waiting}>
          {state.title}
        </StatePanel>
      </div>
    );
  }

  if (state.state === "finished") {
    return (
      <div className="space-y-6">
        {header}
        <h1 className="text-2xl font-bold">{t.finished}</h1>
        <p className="text-lg">{fmt(t.finalRank, { n: String(state.rank), total: String(state.participantCount) })}</p>
        <Leaders t={t} state={state} />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {header}
      <div className="flex items-center justify-between text-sm text-muted-foreground">
        <span>{fmt(t.questionOf, { n: String(state.questionIndex + 1), total: String(state.questionCount) })}</span>
        {asking && left !== null ? (
          <span className="font-mono text-2xl font-bold text-foreground" aria-live="off">
            {fmt(t.timeLeft, { n: String(left) })}
          </span>
        ) : null}
      </div>
      {state.state === "paused" ? <StatePanel variant="offline" title={t.paused} /> : null}
      {q ? (
        <>
          <h1 className="text-xl font-semibold sm:text-2xl">{q.text}</h1>
          {q.multiple && asking && !answered ? <p className="text-sm text-muted-foreground">{t.chooseAll}</p> : null}
          <div role={q.multiple ? "group" : "radiogroup"} aria-label={q.text} className="grid gap-3">
            {q.options.map((option, k) => {
              const mine = (state.myAnswer ?? selection).includes(k);
              const right = state.key?.correct.includes(k) ?? false;
              return (
                <button
                  key={k}
                  type="button"
                  role={q.multiple ? "checkbox" : "radio"}
                  aria-checked={mine}
                  disabled={!asking || answered || sending}
                  onClick={() => setChosen({ index: state.questionIndex, values: toggleChoice(selection, k, q.multiple) })}
                  className={cn(
                    "flex min-h-14 w-full items-center gap-3 border-2 px-4 py-3 text-left text-lg transition-colors focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-default",
                    state.key ? (right ? "border-success bg-success/10" : mine ? "border-destructive bg-destructive/10" : "border-border opacity-70") : mine ? "border-primary bg-primary/10" : "border-border bg-card hover:border-primary",
                  )}
                >
                  <span className="font-bold">{LETTERS[k]}</span>
                  <span className="flex-1">{option}</span>
                  {state.key && right ? <Check aria-hidden className="size-5" /> : null}
                  {state.key && mine && !right ? <X aria-hidden className="size-5" /> : null}
                </button>
              );
            })}
          </div>
          {asking && !answered ? (
            <Button size="lg" className="h-12 w-full text-base" onClick={send} disabled={selection.length === 0 || sending}>
              {sending ? t.sending : t.send}
            </Button>
          ) : null}
          <p role="status" className="text-center text-base font-medium">
            {state.phase === "reveal"
              ? state.myResult
                ? state.myResult.correct
                  ? fmt(t.correct, { n: String(state.myResult.points) })
                  : t.wrong
                : t.noAnswer
              : late === state.questionIndex
                ? t.tooLate
                : answered
                  ? t.sent
                  : null}
          </p>
          {state.phase === "reveal" ? (
            <>
              <p className="text-center text-sm text-muted-foreground">{fmt(t.rank, { n: String(state.rank), total: String(state.participantCount) })}</p>
              <Leaders t={t} state={state} />
            </>
          ) : null}
        </>
      ) : null}
    </div>
  );
}

function Leaders({ t, state }: { t: T; state: PlayerState }) {
  if (state.leaderboard.length === 0) return null;
  return (
    <section className="space-y-2">
      <h2 className="font-semibold">{t.top}</h2>
      <ol className="divide-y divide-border border border-border bg-card">
        {state.leaderboard.map((p) => (
          <li key={`${p.rank}-${p.nickname}`} className={cn("flex items-center gap-3 px-4 py-2", p.nickname === state.nickname && "font-semibold")}>
            <span className="w-6">{p.rank}</span>
            <span className="flex-1">{p.nickname}</span>
            <span className="font-mono">{p.score}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
