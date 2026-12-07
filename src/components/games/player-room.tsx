"use client";

import { ArrowDown, ArrowUp, Check, X } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { LoadingPanel, StatePanel } from "@/components/state-panel";
import { Button } from "@/components/ui/button";
import type { Dictionary } from "@/i18n/dictionaries";
import type { Locale } from "@/i18n/config";
import { api } from "@/lib/api/browser";
import { fmt, formatDateTime } from "@/lib/format";
import { useGameRoom, useNow } from "@/lib/game-room";
import { CrosswordGrid } from "./crossword-grid";
import { TeamBoard } from "./team-board";
import { forgetToken, loadToken, secondsLeft, STEP_GAMES, toggleChoice, type GameKey, type GameProgress, type GameQuestion, type GameType, type PlayerState } from "@/lib/games";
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
  const { state, error, offset, apply, refresh } = useGameRoom<PlayerState>({
    fetchState,
    watch: { method: "WatchPlayer", args: [id, token] },
    revisionOf,
    serverTimeOf,
  });
  const [chosen, setChosen] = useState<{ index: number; value: Draft }>({ index: -1, value: null });
  const [sending, setSending] = useState(false);
  const [late, setLate] = useState<number | null>(null);
  const asking = state?.state === "running" && state.phase === "question";
  const now = useNow(asking === true && state?.deadline !== null);
  const homework = Boolean(state?.homeworkUntil);
  const personalDeadline = homework && asking ? (state?.deadline ?? null) : null;

  // Дома свой таймер никто не закрывает за участника: когда время вышло, снимок перечитывается (сервер покажет решение).
  useEffect(() => {
    if (!personalDeadline) return;
    const wait = Date.parse(personalDeadline) - (Date.now() + offset) + 1700;
    const timer = setTimeout(() => void refresh(), Math.max(wait, 0));
    return () => clearTimeout(timer);
  }, [personalDeadline, offset, refresh]);

  useEffect(() => {
    if (error?.status === 401 || error?.status === 403) forgetToken(id);
  }, [error, id]);

  if (error?.status === 403) return <Lost locale={locale} t={t} text={t.kicked} />;
  if (error?.status === 401) return <Lost locale={locale} t={t} text={t.lost} />;
  if (!state) return <LoadingPanel label={loading} />;

  const q = state.question;
  const draft = chosen.index === state.questionIndex ? chosen.value : q ? startAnswer(state.type, q) : null;
  const ready = q !== null && isReady(state.type, q, draft);
  const answered = state.myAnswer !== null;
  // Колесо удачи: отвечает только выбранный, остальные смотрят.
  const watching = state.type === "wheel" && !state.myTurn;
  const left = secondsLeft(state.deadline, now, offset);

  /** Ход в игре из нескольких ходов: сервер проверяет его и возвращает новое состояние. */
  async function move(body: object) {
    if (!state) return;
    setSending(true);
    const response = await api("POST", `/game-sessions/${id}/moves`, { index: state.questionIndex, move: body }, headers);
    setSending(false);
    if (response.ok) apply((await response.json()) as PlayerState);
    else if (response.status === 409) setLate(state.questionIndex);
  }

  /** Домашний режим: к следующему вопросу (неотвеченный пропускается без баллов). */
  async function next() {
    if (!state) return;
    setSending(true);
    const response = await api("POST", `/game-sessions/${id}/next`, { index: state.questionIndex }, headers);
    setSending(false);
    if (response.ok) apply((await response.json()) as PlayerState);
    else void refresh();
  }

  async function send() {
    if (!state || !ready) return;
    setSending(true);
    const response = await api("POST", `/game-sessions/${id}/answers`, { index: state.questionIndex, answer: draft }, headers);
    setSending(false);
    if (response.ok) apply((await response.json()) as PlayerState);
    else if (response.status === 409) setLate(state.questionIndex);
  }

  const header = (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3 text-sm">
      <span className="font-medium">
        {fmt(t.you, { name: state.nickname })}
        {typeof state.team === "number" ? ` · ${fmt(t.team, { n: String(state.team + 1) })}` : null}
      </span>
      <span className="font-mono">{fmt(t.score, { n: String(state.score) })}</span>
      {state.homeworkUntil ? <span className="w-full text-muted-foreground">{fmt(t.homeworkUntil, { date: formatDateTime(state.homeworkUntil, locale) })}</span> : null}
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
        <span>{state.type === "jeopardy" ? (q?.category ? fmt(t.cost, { category: q.category, value: String(q.points) }) : null) : fmt(t.questionOf, { n: String(state.questionIndex + 1), total: String(state.questionCount) })}</span>
        {asking && left !== null ? (
          <span className="font-mono text-2xl font-bold text-foreground" aria-live="off">
            {fmt(t.timeLeft, { n: String(left) })}
          </span>
        ) : null}
      </div>
      {state.state === "paused" ? <StatePanel variant="offline" title={t.paused} /> : null}
      {state.type === "wheel" && q ? (
        <p className={`text-center text-lg font-semibold ${state.myTurn ? "text-primary" : ""}`}>
          {state.myTurn ? t.yourTurn : state.chosen ? fmt(state.phase === "reveal" ? t.theirResult : t.theirTurn, { name: state.chosen }) : null}
        </p>
      ) : null}
      {state.phase === "board" && state.state === "running" ? (
        <>
          <StatePanel variant="success" title={t.waitingPick} />
          <p className="text-center text-sm text-muted-foreground">{fmt(t.rank, { n: String(state.rank), total: String(state.participantCount) })}</p>
        </>
      ) : null}
      {q ? (
        <>
          <h1 className="text-xl font-semibold sm:text-2xl">{q.text}</h1>
          {STEP_GAMES.includes(state.type) ? (
            <StepAnswer type={state.type} q={q} t={t} progress={state.progress} gameKey={state.key} locked={!asking || answered || sending} onMove={move} />
          ) : null}
          <PlayerAnswer
            type={state.type}
            q={q}
            t={t}
            value={(state.myAnswer as Draft) ?? draft}
            gameKey={state.key}
            locked={!asking || answered || sending || watching}
            onChange={(value) => setChosen({ index: state.questionIndex, value })}
          />
          {asking && !answered && !watching && !STEP_GAMES.includes(state.type) ? (
            <Button size="lg" className="h-12 w-full text-base" onClick={send} disabled={!ready || sending}>
              {sending ? t.sending : t.send}
            </Button>
          ) : null}
          <p role="status" className="text-center text-base font-medium">
            {state.phase === "reveal"
              ? state.myResult
                ? state.myResult.correct
                  ? fmt(t.correct, { n: String(state.myResult.points) })
                  : state.myResult.points < 0
                    ? fmt(t.wrongMinus, { n: String(state.myResult.points) })
                    : t.wrong
                : watching
                  ? null
                  : t.noAnswer
              : late === state.questionIndex
                ? t.tooLate
                : answered
                  ? t.sent
                  : null}
          </p>
          {homework && state.phase === "reveal" ? (
            <Button size="lg" className="h-12 w-full text-base" onClick={next} disabled={sending}>
              {state.questionIndex + 1 >= state.questionCount ? t.finishHomework : t.nextQuestion}
            </Button>
          ) : null}
          {homework && asking && !answered ? (
            <Button variant="ghost" className="w-full" onClick={() => window.confirm(t.skipConfirm) && next()} disabled={sending}>
              {t.skip}
            </Button>
          ) : null}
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
    <>
      <TeamBoard teams={state.teams ?? []} labels={t} mine={state.team} />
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
    </>
  );
}

/** Черновик ответа: викторина и соответствия — номера, правда/ложь — да/нет, пропуски — текст. */
type Draft = number[] | boolean | string | null;

function isReady(type: GameType, q: GameQuestion, draft: Draft): boolean {
  switch (type) {
    case "truefalse":
      return typeof draft === "boolean";
    case "gaps":
    case "flashcards":
      return typeof draft === "string" && draft.trim() !== "";
    case "matching":
      return Array.isArray(draft) && draft.length === (q.lefts ?? []).length && draft.every((v) => v >= 0) && new Set(draft).size === draft.length;
    case "sequence":
      return Array.isArray(draft) && draft.length === (q.items ?? []).length;
    case "sorting":
      return Array.isArray(draft) && draft.length === (q.items ?? []).length && draft.every((v) => v >= 0);
    default:
      return Array.isArray(draft) && draft.length > 0;
  }
}

/** Начальный ответ: в последовательности — пункты в показанном порядке (их можно сразу отправить), у остальных — пусто. */
function startAnswer(type: GameType, q: GameQuestion): Draft {
  return type === "sequence" ? (q.items ?? []).map((_, i) => i) : null;
}

const choiceClass = (key: boolean, right: boolean, mine: boolean) =>
  cn(
    "flex min-h-14 w-full items-center gap-3 border-2 px-4 py-3 text-left text-lg transition-colors focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-default",
    key ? (right ? "border-success bg-success/10" : mine ? "border-destructive bg-destructive/10" : "border-border opacity-70") : mine ? "border-primary bg-primary/10" : "border-border bg-card hover:border-primary",
  );

type AnswerProps = { type: GameType; q: GameQuestion; t: T; value: Draft; gameKey: GameKey | null; locked: boolean; onChange: (value: Draft) => void };

/** Поле ответа своей игры; после показа решения — верный ответ рядом с выбранным. */
function PlayerAnswer({ type, q, t, value, gameKey, locked, onChange }: AnswerProps) {
  switch (type) {
    case "truefalse":
      return (
        <div role="radiogroup" aria-label={q.text} className="grid grid-cols-2 gap-3">
          {[true, false].map((option) => (
            <button key={String(option)} type="button" role="radio" aria-checked={value === option} disabled={locked} onClick={() => onChange(option)} className={choiceClass(gameKey !== null, gameKey?.answer === option, value === option)}>
              <span className="flex-1 text-center font-semibold">{option ? t.trueLabel : t.falseLabel}</span>
            </button>
          ))}
        </div>
      );
    case "memory":
    case "wordguess":
    case "quest":
      return null;
    case "gaps":
    case "flashcards":
      return (
        <div className="space-y-2">
          <input
            className="h-12 w-full rounded-sm border border-input bg-card px-3 text-lg outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
            aria-label={t.typeAnswer}
            placeholder={t.typeAnswer}
            autoComplete="off"
            maxLength={100}
            disabled={locked}
            value={typeof value === "string" ? value : ""}
            onChange={(e) => onChange(e.target.value)}
          />
          {gameKey?.answers ? <p className="border border-success bg-success/10 p-3">{fmt(t.acceptedAnswers, { answers: gameKey.answers.join(" / ") })}</p> : null}
        </div>
      );
    case "matching": {
      const lefts = q.lefts ?? [];
      const rights = q.rights ?? [];
      const picks = Array.isArray(value) && value.length === lefts.length ? value : lefts.map(() => -1);
      return (
        <fieldset className="space-y-3">
          <legend className="mb-2 text-sm text-muted-foreground">{t.matchHint}</legend>
          {lefts.map((left, k) => {
            const right = gameKey?.match?.[k];
            return (
              <label key={k} className="grid gap-1 sm:grid-cols-2 sm:items-center sm:gap-3">
                <span className="text-lg">{left}</span>
                <select
                  className={cn(
                    "h-12 w-full rounded-sm border-2 bg-card px-3 text-base outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                    gameKey ? (picks[k] === right ? "border-success" : "border-destructive") : "border-input",
                  )}
                  disabled={locked}
                  value={picks[k]}
                  onChange={(e) => onChange(picks.map((p, j) => (j === k ? Number(e.target.value) : p)))}
                >
                  <option value={-1}>{t.pick}</option>
                  {rights.map((r, j) => (
                    <option key={j} value={j}>
                      {r}
                    </option>
                  ))}
                </select>
                {gameKey && picks[k] !== right && right !== undefined ? <span className="text-sm text-muted-foreground sm:col-start-2">✓ {rights[right]}</span> : null}
              </label>
            );
          })}
        </fieldset>
      );
    }
    case "sequence": {
      const items = q.items ?? [];
      const order = Array.isArray(value) && value.length === items.length ? value : items.map((_, i) => i);
      const move = (k: number, by: number) => {
        const next = [...order];
        [next[k], next[k + by]] = [next[k + by], next[k]];
        onChange(next);
      };
      return (
        <div className="space-y-2">
          {!locked ? <p className="text-sm text-muted-foreground">{t.orderHint}</p> : null}
          <ol className="space-y-2">
            {order.map((itemIndex, k) => {
              const right = gameKey?.order ? gameKey.order[k] === itemIndex : false;
              return (
                <li key={itemIndex} className={cn(choiceClass(gameKey !== null, right, gameKey !== null && !right), "cursor-default")}>
                  <span className="w-6 font-bold">{k + 1}</span>
                  <span className="flex-1">{items[itemIndex]}</span>
                  {!locked ? (
                    <span className="flex gap-1">
                      <Button type="button" variant="outline" size="icon-lg" disabled={k === 0} aria-label={fmt(t.moveUp, { item: items[itemIndex] })} onClick={() => move(k, -1)}>
                        <ArrowUp aria-hidden />
                      </Button>
                      <Button type="button" variant="outline" size="icon-lg" disabled={k === order.length - 1} aria-label={fmt(t.moveDown, { item: items[itemIndex] })} onClick={() => move(k, 1)}>
                        <ArrowDown aria-hidden />
                      </Button>
                    </span>
                  ) : null}
                  {gameKey?.order && !right ? <span className="text-sm text-muted-foreground">✓ {items[gameKey.order[k]]}</span> : null}
                </li>
              );
            })}
          </ol>
        </div>
      );
    }
    case "sorting": {
      const items = q.items ?? [];
      const categories = q.categories ?? [];
      const picks = Array.isArray(value) && value.length === items.length ? value : items.map(() => -1);
      return (
        <fieldset className="space-y-3">
          <legend className="mb-2 text-sm text-muted-foreground">{t.sortHint}</legend>
          {items.map((item, k) => {
            const right = gameKey?.groups?.[k];
            return (
              <label key={k} className="grid gap-1 sm:grid-cols-2 sm:items-center sm:gap-3">
                <span className="text-lg">{item}</span>
                <select
                  className={cn(
                    "h-12 w-full rounded-sm border-2 bg-card px-3 text-base outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                    gameKey ? (picks[k] === right ? "border-success" : "border-destructive") : "border-input",
                  )}
                  disabled={locked}
                  value={picks[k]}
                  onChange={(e) => onChange(picks.map((p, j) => (j === k ? Number(e.target.value) : p)))}
                >
                  <option value={-1}>{t.pick}</option>
                  {categories.map((c, j) => (
                    <option key={j} value={j}>
                      {c}
                    </option>
                  ))}
                </select>
                {gameKey && picks[k] !== right && right !== undefined ? <span className="text-sm text-muted-foreground sm:col-start-2">✓ {categories[right]}</span> : null}
              </label>
            );
          })}
        </fieldset>
      );
    }
    default: {
      const selection = Array.isArray(value) ? value : [];
      const multiple = q.multiple === true;
      return (
        <>
          {multiple && !locked ? <p className="text-sm text-muted-foreground">{t.chooseAll}</p> : null}
          <div role={multiple ? "group" : "radiogroup"} aria-label={q.text} className="grid gap-3">
            {(q.options ?? []).map((option, k) => {
              const mine = selection.includes(k);
              const right = gameKey?.correct?.includes(k) ?? false;
              return (
                <button
                  key={k}
                  type="button"
                  role={multiple ? "checkbox" : "radio"}
                  aria-checked={mine}
                  disabled={locked}
                  onClick={() => onChange(toggleChoice(selection, k, multiple))}
                  className={choiceClass(gameKey !== null, right, mine)}
                >
                  <span className="font-bold">{LETTERS[k]}</span>
                  <span className="flex-1">{option}</span>
                  {gameKey && right ? <Check aria-hidden className="size-5" /> : null}
                  {gameKey && mine && !right ? <X aria-hidden className="size-5" /> : null}
                </button>
              );
            })}
          </div>
        </>
      );
    }
  }
}

/** Игры из нескольких ходов: каждый ход — запрос к серверу, на экране — то, что сервер разрешил показать. */
function StepAnswer({ type, q, t, progress, gameKey, locked, onMove }: {
  type: GameType;
  q: GameQuestion;
  t: T;
  progress: GameProgress | null;
  gameKey: GameKey | null;
  locked: boolean;
  onMove: (move: object) => void;
}) {
  const [letter, setLetter] = useState("");
  const [words, setWords] = useState<string[]>([]);
  if (type === "crossword") {
    const entries = q.entries ?? [];
    const shown = progress?.words ?? words;
    const groups = [
      { title: t.across, list: entries.map((e, i) => ({ e, i })).filter((x) => x.e.across) },
      { title: t.down, list: entries.map((e, i) => ({ e, i })).filter((x) => !x.e.across) },
    ];
    return (
      <div className="space-y-4">
        <CrosswordGrid width={q.width ?? 0} height={q.height ?? 0} entries={entries} words={gameKey?.words ?? shown} label={t.grid} />
        {!locked ? <p className="text-sm text-muted-foreground">{t.crosswordHint}</p> : null}
        {groups.map((g) =>
          g.list.length > 0 ? (
            <fieldset key={g.title} className="space-y-2">
              <legend className="font-semibold">{g.title}</legend>
              {g.list.map(({ e, i }) => {
                const result = progress?.results?.[i];
                return (
                  <label key={i} className="block space-y-1 text-sm">
                    <span className="block">{fmt(t.entry, { n: String(e.number), clue: e.clue, len: String(e.length) })}</span>
                    <input
                      className={cn(
                        "h-11 w-full rounded-sm border-2 bg-card px-3 font-mono text-lg tracking-[0.2em] uppercase outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                        result === undefined ? "border-input" : result ? "border-success" : "border-destructive",
                      )}
                      maxLength={e.length}
                      autoComplete="off"
                      disabled={locked}
                      value={shown[i] ?? ""}
                      onChange={(ev) => setWords(entries.map((_, j) => (j === i ? ev.target.value : (words[j] ?? ""))))}
                    />
                    {gameKey?.words && result === false ? <span className="text-muted-foreground">✓ {gameKey.words[i]}</span> : null}
                  </label>
                );
              })}
            </fieldset>
          ) : null,
        )}
        {!locked ? (
          <Button size="lg" className="h-12 w-full text-base" onClick={() => onMove({ words: entries.map((_, i) => words[i] ?? "") })}>
            {t.submitCrossword}
          </Button>
        ) : null}
      </div>
    );
  }
  if (type === "quest") {
    const total = progress?.total ?? q.stationCount ?? 0;
    const passed = progress?.station ?? 0;
    return (
      <div className="space-y-3">
        <ol className="flex gap-1" aria-label={fmt(t.station, { n: String(Math.min(passed + 1, total)), total: String(total) })}>
          {Array.from({ length: total }, (_, i) => (
            <li key={i} className={cn("h-2 flex-1", i < passed ? "bg-primary" : i === passed ? "bg-primary/40" : "bg-muted")} />
          ))}
        </ol>
        {gameKey?.stations ? (
          <ol className="space-y-1 text-sm">
            {gameKey.stations.map((s, i) => (
              <li key={i} className={i < passed ? "text-success" : "text-muted-foreground"}>
                {fmt(t.station, { n: String(i + 1), total: String(total) })}: {s.task} — {s.answers.join(", ")}
              </li>
            ))}
          </ol>
        ) : passed >= total ? (
          <p className="text-center text-lg font-semibold text-success">{t.questDone}</p>
        ) : (
          <>
            <p className="text-sm text-muted-foreground">{fmt(t.station, { n: String(passed + 1), total: String(total) })}</p>
            <p className="text-lg font-semibold">{progress?.task}</p>
            {progress?.hint ? <p className="border-l-2 border-primary pl-3 text-sm">{fmt(t.questHint, { hint: progress.hint })}</p> : null}
            <p role="status" className={cn("text-sm font-medium", progress?.last === false ? "text-destructive" : "text-success")}>
              {progress?.last === false ? t.questWrong : progress?.last ? t.questRight : null}
            </p>
            {!locked ? (
              <form
                className="flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (letter.trim()) onMove({ answer: letter.trim() });
                  setLetter("");
                }}
              >
                <input
                  className="h-12 min-w-0 flex-1 rounded-sm border border-input bg-card px-3 text-lg outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                  aria-label={t.questAnswer}
                  maxLength={100}
                  autoComplete="off"
                  value={letter}
                  onChange={(e) => setLetter(e.target.value)}
                />
                <Button type="submit" size="lg" className="h-12" disabled={letter.trim() === ""}>
                  {t.questSend}
                </Button>
              </form>
            ) : null}
          </>
        )}
      </div>
    );
  }
  if (type === "memory") {
    const count = q.count ?? 0;
    const faces = gameKey?.cards ?? progress?.faces ?? [];
    const found = new Set(progress?.found ?? []);
    return (
      <div className="space-y-3">
        <p className="text-sm text-muted-foreground">
          {t.memoryHint} · {fmt(t.foundPairs, { n: String(found.size / 2), total: String(count / 2) })} · {fmt(t.attempts, { n: String(progress?.attempts ?? 0) })}
        </p>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {Array.from({ length: count }, (_, i) => {
            const face = faces[i];
            return (
              <button
                key={i}
                type="button"
                disabled={locked || found.has(i) || progress?.open === i}
                aria-label={`${fmt(t.card, { n: String(i + 1) })}: ${face ?? t.hidden}`}
                onClick={() => onMove({ card: i })}
                className={cn(
                  "flex min-h-20 items-center justify-center border-2 p-2 text-center text-base transition-colors focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-default",
                  found.has(i) ? "border-success bg-success/10" : face ? "border-primary bg-card" : "border-border bg-primary/10 hover:border-primary",
                )}
              >
                {face ?? "?"}
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  const mask = gameKey?.word ?? progress?.mask ?? q.mask ?? "";
  const guessed = progress?.guessed ?? [];
  return (
    <div className="space-y-3">
      <p aria-label={mask} className="font-mono text-3xl font-bold tracking-[0.3em] break-all">
        {mask}
      </p>
      <p className="text-sm text-muted-foreground">
        {fmt(t.mistakes, { n: String(progress?.mistakes ?? 0), max: String(progress?.maxMistakes ?? q.maxMistakes ?? 0) })}
        {guessed.length > 0 ? ` · ${fmt(t.guessed, { letters: guessed.join(", ") })}` : null}
      </p>
      {!locked ? (
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (letter.trim()) onMove({ letter: letter.trim() });
            setLetter("");
          }}
        >
          <input
            className="h-12 w-20 rounded-sm border border-input bg-card px-3 text-center text-2xl uppercase outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
            aria-label={t.letter}
            maxLength={1}
            autoComplete="off"
            value={letter}
            onChange={(e) => setLetter(e.target.value)}
          />
          <Button type="submit" size="lg" className="h-12" disabled={letter.trim() === ""}>
            {t.tryLetter}
          </Button>
        </form>
      ) : (
        <p className="sr-only">{t.wordHint}</p>
      )}
    </div>
  );
}
