"use client";

import { Check, Copy, Download, Lock, LockOpen, Pause, Play, SkipForward, Square, UserX, Eye, RotateCw } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { QrCode } from "@/components/auth/qr-code";
import { StatePanel } from "@/components/state-panel";
import { Button } from "@/components/ui/button";
import type { Dictionary } from "@/i18n/dictionaries";
import type { Locale } from "@/i18n/config";
import { api } from "@/lib/api/browser";
import { fmt, formatDateTime } from "@/lib/format";
import { useGameRoom, useNow } from "@/lib/game-room";
import { boardColumns, joinUrl, secondsLeft, type GameTeam, type HostState } from "@/lib/games";
import { cn } from "@/lib/utils";
import { CrosswordGrid } from "./crossword-grid";
import { GapAnalysis } from "./gap-analysis";
import { TeamBoard } from "./team-board";
import { WheelSpinner } from "./wheel-spinner";

type T = Dictionary["games"];

const LETTERS = ["A", "B", "C", "D", "E", "F"];
const revisionOf = (s: HostState) => s.revision;
const serverTimeOf = (s: HostState) => s.serverTime;

/**
 * Экран учителя (часть 6.2): его показывают на доске. Ключ ответа приходит с сервера только после «Показать ответ».
 * Команда несёт номер вопроса на экране: если комната ушла вперёд (двойное нажатие, вторая вкладка), сервер отвечает 409,
 * а экран просто обновляется.
 */
export function HostRoom({ id, locale, t, errors, initial }: { id: string; locale: Locale; t: T; errors: Dictionary["quiz"]["errors"]; initial: HostState }) {
  const r = t.room;
  const fetchState = useCallback(async () => {
    const response = await api("GET", `/game-sessions/${id}`);
    if (response.ok) return { ok: true as const, data: (await response.json()) as HostState };
    return { ok: false as const, status: response.status };
  }, [id]);
  const { state, error, status, offset, refresh, apply } = useGameRoom<HostState>({
    fetchState,
    watch: { method: "WatchHost", args: [id] },
    revisionOf,
    serverTimeOf,
    initial,
  });
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  // Адрес сайта известен только в браузере: QR рисуется после монтирования (без расхождения с серверной отрисовкой).
  const [origin, setOrigin] = useState<string | null>(null);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setOrigin(window.location.origin);
  }, []);
  const room = state ?? initial;
  // Домашний режим (ADR-0081): вопросы каждый открывает сам — у учителя только вход, исключение и завершение.
  const homework = Boolean(room.homeworkUntil);
  const asking = room.state === "running" && room.phase === "question" && !homework;
  const now = useNow(asking && room.deadline !== null);
  const left = secondsLeft(room.deadline, now, offset);
  const link = origin ? joinUrl(origin, locale, room.pin) : "";

  async function control(action: string, extra: { index?: number; participantId?: string } = {}) {
    setBusy(true);
    setNotice(null);
    const response = await api("POST", `/game-sessions/${id}/controls`, { action, ...extra });
    setBusy(false);
    if (response.ok) apply((await response.json()) as HostState);
    else {
      setNotice(response.status === 409 ? r.wrongState : r.actionFailed);
      void refresh();
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* буфер обмена недоступен — ссылка видна на экране */
    }
  }

  if (error?.status === 404 && !state) return <StatePanel variant="error" title={r.notFound} />;

  const active = room.participants.filter((p) => !p.kicked);
  const board = room.board ?? null;
  const last = board ? board.every((c) => c.played) : room.questionIndex + 1 >= room.questionCount;
  const question = room.question;
  const chosenName = active.find((p) => p.id === room.chosenId)?.nickname ?? null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{room.title}</h1>
          <p className="text-sm text-muted-foreground">
            {t.states[room.state]}
            {room.homeworkUntil
              ? ` · ${fmt(r.homeworkUntil, { date: formatDateTime(room.homeworkUntil, locale) })}`
              : room.state !== "lobby" && room.state !== "finished" && !board
                ? ` · ${fmt(r.questionOf, { n: String(room.questionIndex + 1), total: String(room.questionCount) })}`
                : null}
          </p>
        </div>
        <p role="status" className="text-xs text-muted-foreground">
          {status === "live" ? r.live : status === "polling" ? r.polling : null}
        </p>
      </div>

      {notice ? <StatePanel variant="error" title={notice} /> : null}

      {room.state !== "finished" ? (
        <section aria-label={r.pinLabel} className="flex flex-wrap items-center gap-6 border border-border bg-card p-5">
          {link ? <QrCode value={link} label={r.qrLabel} size={room.state === "lobby" || homework ? 220 : 120} /> : <div className={room.state === "lobby" || homework ? "size-[220px]" : "size-[120px]"} aria-hidden />}
          <div className="space-y-2">
            <p className="text-sm text-muted-foreground">{r.pinLabel}</p>
            <p className="font-mono text-5xl font-bold tracking-[0.2em] sm:text-6xl">{room.pin}</p>
            <p className="max-w-md text-sm text-muted-foreground">{fmt(r.joinAt, { url: `${(origin ?? "").replace(/^https?:\/\//, "")}/${locale}/play` })}</p>
            {homework ? <p className="max-w-md text-sm">{r.homeworkHint}</p> : null}
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="outline" size="sm" onClick={copy}>
                {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
                {copied ? r.copied : r.copyLink}
              </Button>
              {room.locked ? <span className="text-sm font-medium text-destructive">{r.locked}</span> : null}
            </div>
          </div>
        </section>
      ) : null}

      {/* Управление */}
      <div className="flex flex-wrap gap-2">
        {room.state === "lobby" ? (
          <Button size="lg" onClick={() => control("start")} disabled={busy || active.length === 0}>
            <Play aria-hidden />
            {r.startGame}
          </Button>
        ) : null}
        {asking ? (
          <Button size="lg" onClick={() => control("reveal", { index: room.questionIndex })} disabled={busy}>
            <Eye aria-hidden />
            {r.reveal}
          </Button>
        ) : null}
        {room.state === "running" && room.phase === "reveal" && !homework ? (
          <Button size="lg" onClick={() => control("next", { index: room.questionIndex })} disabled={busy}>
            <SkipForward aria-hidden />
            {last ? r.finishLast : board ? r.toBoard : r.next}
          </Button>
        ) : null}
        {room.state === "running" && !homework ? (
          <Button size="lg" variant="outline" onClick={() => control("pause")} disabled={busy}>
            <Pause aria-hidden />
            {r.pause}
          </Button>
        ) : null}
        {room.state === "paused" ? (
          <Button size="lg" onClick={() => control("resume")} disabled={busy}>
            <Play aria-hidden />
            {r.resume}
          </Button>
        ) : null}
        {room.state !== "finished" ? (
          <>
            <Button size="lg" variant="outline" onClick={() => control(room.locked ? "unlock" : "lock")} disabled={busy}>
              {room.locked ? <LockOpen aria-hidden /> : <Lock aria-hidden />}
              {room.locked ? r.unlock : r.lock}
            </Button>
            <Button size="lg" variant="destructive" onClick={() => window.confirm(r.finishConfirm) && control("finish")} disabled={busy}>
              <Square aria-hidden />
              {r.finish}
            </Button>
          </>
        ) : null}
      </div>

      {/* Табло своей игры: учитель выбирает вопрос */}
      {board && room.state === "running" && room.phase === "board" ? (
        <section className="space-y-3 border border-border bg-card p-5">
          <h2 className="font-semibold">{r.board}</h2>
          <p className="text-sm text-muted-foreground">{r.pickHint}</p>
          <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${boardColumns(board).length}, minmax(0, 1fr))` }}>
            {boardColumns(board).map((column) => (
              <div key={column.category} className="space-y-2">
                <p className="min-h-10 text-center text-sm font-semibold break-words">{column.category}</p>
                {column.cells.map((cell) => (
                  <Button
                    key={cell.index}
                    size="lg"
                    variant={cell.played ? "ghost" : "default"}
                    className="h-14 w-full font-mono text-lg"
                    disabled={busy || cell.played}
                    aria-label={`${fmt(r.cell, { category: cell.category, value: String(cell.value) })}${cell.played ? ` (${r.played})` : ""}`}
                    onClick={() => control("pick", { index: cell.index })}
                  >
                    {cell.played ? "—" : cell.value}
                  </Button>
                ))}
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {/* Вопрос */}
      {question && room.state !== "finished" ? (
        <section className="space-y-4 border border-border bg-card p-5" aria-live="polite">
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
            <span>{fmt(r.answered, { n: String(room.answeredCount), total: String(room.type === "wheel" ? 1 : active.length) })}</span>
            <span className="font-mono text-2xl font-bold text-foreground">
              {room.state === "paused" ? r.paused : asking ? (left === null ? r.noTimer : fmt(r.timeLeft, { n: String(left) })) : null}
            </span>
          </div>
          {room.type === "wheel" ? (
            <div className="flex flex-wrap items-center gap-6">
              <WheelSpinner players={active} chosenId={room.chosenId ?? null} />
              <div className="space-y-3">
                <p role="status" className="text-2xl font-bold">
                  {chosenName ? fmt(r.wheelChose, { name: chosenName }) : r.wheelNobody}
                </p>
                {asking && room.answeredCount === 0 ? (
                  <Button variant="outline" onClick={() => control("spin", { index: room.questionIndex })} disabled={busy}>
                    <RotateCw aria-hidden />
                    {r.spinAgain}
                  </Button>
                ) : null}
              </div>
            </div>
          ) : null}
          <h2 className="text-2xl font-semibold sm:text-3xl">{question.text}</h2>
          <HostAnswers room={room} r={r} />
        </section>
      ) : null}

      {room.state === "finished" ? <Results id={id} t={t} locale={locale} errors={errors} /> : null}

      <TeamBoard teams={room.teams ?? []} labels={r} />

      <div className="grid gap-6 lg:grid-cols-2">
        {room.leaderboard.length > 0 && room.state !== "lobby" ? (
          <section className="space-y-2">
            <h2 className="font-semibold">{r.leaderboard}</h2>
            <ol className="divide-y divide-border border border-border bg-card">
              {room.leaderboard.map((p) => (
                <li key={`${p.rank}-${p.nickname}`} className="flex items-center gap-3 px-4 py-2">
                  <span className="w-6 font-bold">{p.rank}</span>
                  <span className="flex-1">{p.nickname}</span>
                  <span className="font-mono">{p.score}</span>
                </li>
              ))}
            </ol>
          </section>
        ) : null}
        <section className="space-y-2">
          <h2 className="font-semibold">{fmt(r.participants, { n: String(active.length) })}</h2>
          {active.length === 0 ? (
            <p className="text-sm text-muted-foreground">{room.state === "lobby" ? r.waiting : r.noParticipants}</p>
          ) : (
            <ul className="flex flex-wrap gap-2">
              {active.map((p) => (
                <li key={p.id} className={cn("flex items-center gap-1 border bg-card py-1 pl-3 pr-1 text-sm", p.answered && asking ? "border-primary" : "border-border")}>
                  {p.answered && asking ? <Check aria-hidden className="size-3.5 text-primary" /> : null}
                  <span>{p.nickname}</span>
                  {room.type === "quest" && typeof p.passed === "number" && room.state !== "lobby" ? (
                    <span className="text-xs text-muted-foreground">· {fmt(r.stationsPassed, { n: String(p.passed), total: String(question?.stationCount ?? 0) })}</span>
                  ) : null}
                  {homework && typeof p.done === "number" ? (
                    <span className="text-xs text-muted-foreground">· {fmt(r.done, { n: String(p.done), total: String(room.questionCount) })}</span>
                  ) : null}
                  {typeof p.team === "number" ? <span className="text-xs text-muted-foreground">· {fmt(r.team, { n: String(p.team + 1) })}</span> : null}
                  {p.registered ? <span className="sr-only">({r.registered})</span> : null}
                  {room.state !== "finished" ? (
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={fmt(r.kick, { name: p.nickname })}
                      title={fmt(r.kick, { name: p.nickname })}
                      onClick={() => window.confirm(fmt(r.kickConfirm, { name: p.nickname })) && control("kick", { participantId: p.id })}
                    >
                      <UserX aria-hidden />
                    </Button>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <Link className="inline-block text-sm text-primary underline-offset-4 hover:underline" href={`/${locale}/teacher/games`}>
        {r.backToRooms}
      </Link>
    </div>
  );
}

type Results = {
  participants: { rank: number; nickname: string; score: number; correct: number; answered: number }[];
  questions: { index: number; text: string; answered: number; correct: number }[];
  teams?: GameTeam[] | null;
};

/** Итоги: загружаются один раз после завершения; Excel — тем же адресом через сайт. */
function Results({ id, t, locale, errors }: { id: string; t: T; locale: Locale; errors: Dictionary["quiz"]["errors"] }) {
  const r = t.room;
  const [data, setData] = useState<Results | null>(null);
  useEffect(() => {
    let stopped = false;
    void api("GET", `/game-sessions/${id}/results`).then(async (response) => {
      if (response.ok && !stopped) setData((await response.json()) as Results);
    });
    return () => {
      stopped = true;
    };
  }, [id]);

  return (
    <section className="space-y-4 border border-border bg-card p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-semibold">{r.results}</h2>
        <Button asChild variant="outline">
          <a href={`/api/v1/game-sessions/${id}/results.xlsx?locale=${locale}`} download>
            <Download aria-hidden />
            {r.downloadExcel}
          </a>
        </Button>
      </div>
      {data?.teams?.length ? <TeamBoard teams={data.teams} labels={r} /> : null}
      {data ? (
        <div className="grid gap-6 lg:grid-cols-2">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-muted-foreground">
                <th className="py-2 pr-2 font-medium">{r.rank}</th>
                <th className="py-2 pr-2 font-medium">{r.nickname}</th>
                <th className="py-2 pr-2 text-right font-medium">{r.score}</th>
                <th className="py-2 text-right font-medium">{r.correctCount}</th>
              </tr>
            </thead>
            <tbody>
              {data.participants.map((p) => (
                <tr key={`${p.rank}-${p.nickname}`} className="border-b border-border">
                  <td className="py-2 pr-2 font-bold">{p.rank}</td>
                  <td className="py-2 pr-2">{p.nickname}</td>
                  <td className="py-2 pr-2 text-right font-mono">{p.score}</td>
                  <td className="py-2 text-right">
                    {p.correct}/{data.questions.length}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="space-y-2">
            <h3 className="font-medium">{r.resultsQuestions}</h3>
            <ol className="space-y-2 text-sm">
              {data.questions.map((q) => (
                <li key={q.index} className="flex gap-3">
                  <span className="w-6 shrink-0 font-bold">{q.index + 1}</span>
                  <span className="flex-1">{q.text}</span>
                  <span className="shrink-0 text-muted-foreground">{fmt(r.correctRate, { n: String(q.correct), total: String(q.answered) })}</span>
                </li>
              ))}
            </ol>
          </div>
        </div>
      ) : null}
      {data && data.questions.some((q) => q.answered > 0) ? <GapAnalysis sessionId={id} locale={locale} t={r.analysis} errors={errors} /> : null}
    </section>
  );
}

/** Варианты и итог вопроса на экране учителя; ключ — только после показа решения (его присылает сервер). */
function HostAnswers({ room, r }: { room: HostState; r: T["room"] }) {
  const q = room.question;
  const key = room.key;
  const tally = room.tally;
  if (!q) return null;
  const box = (right: boolean) => cn("flex items-center gap-3 border p-4 text-lg", key ? (right ? "border-success bg-success/10" : "border-border opacity-70") : "border-border");
  const counts =
    tally && room.type !== "quiz" && room.type !== "jeopardy" && room.type !== "truefalse" ? (
      <p className="text-sm text-muted-foreground">
        {fmt(r.correctCount, { n: String(tally[0] ?? 0) })} · {fmt(r.wrongCount, { n: String(tally[1] ?? 0) })}
      </p>
    ) : null;

  switch (room.type) {
    case "truefalse":
      return (
        <ul className="grid gap-3 sm:grid-cols-2">
          {[true, false].map((value, k) => (
            <li key={k} className={box(key?.answer === value)}>
              <span className="flex-1 font-semibold">{value ? r.trueLabel : r.falseLabel}</span>
              {key?.answer === value ? <Check aria-hidden className="size-5" /> : null}
              {tally ? <span className="text-sm text-muted-foreground">{fmt(r.chosen, { n: String(tally[k] ?? 0) })}</span> : null}
            </li>
          ))}
        </ul>
      );
    case "memory":
      return (
        <div className="space-y-2">
          {key?.cards ? <p className="text-sm text-muted-foreground">{key.cards.join(" · ")}</p> : null}
          {counts}
        </div>
      );
    case "crossword": {
      const entries = q.entries ?? [];
      return (
        <div className="space-y-3">
          <CrosswordGrid width={q.width ?? 0} height={q.height ?? 0} entries={entries} words={key?.words ?? []} label={r.across} />
          <div className="grid gap-3 text-base sm:grid-cols-2">
            {[true, false].map((across) => (
              <ol key={String(across)} className="space-y-1">
                <li className="font-semibold">{across ? r.across : r.down}</li>
                {entries.filter((e) => e.across === across).map((e) => (
                  <li key={`${e.number}-${across}`}>
                    {e.number}. {e.clue}
                  </li>
                ))}
              </ol>
            ))}
          </div>
          {counts}
        </div>
      );
    }
    case "quest":
      return (
        <div className="space-y-2">
          {key?.stations ? (
            <ol className="space-y-1 text-base">
              {key.stations.map((s, i) => (
                <li key={i}>{fmt(r.questKey, { n: String(i + 1), task: s.task, answers: s.answers.join(", ") })}</li>
              ))}
            </ol>
          ) : null}
          {counts}
        </div>
      );
    case "wordguess":
      return (
        <div className="space-y-2">
          <p className="font-mono text-4xl font-bold tracking-[0.3em] break-all">{key?.word ?? q.mask}</p>
          {counts}
        </div>
      );
    case "gaps":
    case "flashcards":
      return (
        <div className="space-y-2">
          {key?.answers ? <p className="border border-success bg-success/10 p-4 text-lg">{fmt(r.acceptedAnswers, { answers: key.answers.join(" / ") })}</p> : null}
          {counts}
        </div>
      );
    case "matching": {
      const rights = q.rights ?? [];
      return (
        <div className="space-y-2">
          <ul className="grid gap-2 sm:grid-cols-2">
            {(q.lefts ?? []).map((left, k) => (
              <li key={k} className={box(true)}>
                <span className="flex-1">{left}</span>
                <span aria-hidden>—</span>
                <span className="flex-1">{key?.match ? rights[key.match[k]] : "?"}</span>
              </li>
            ))}
          </ul>
          {!key ? <p className="text-sm text-muted-foreground">{rights.join(" · ")}</p> : null}
          {counts}
        </div>
      );
    }
    case "sequence": {
      const items = q.items ?? [];
      return (
        <div className="space-y-2">
          {key?.order ? <p className="text-sm font-medium">{r.correctOrder}</p> : null}
          <ol className="space-y-2">
            {(key?.order ?? items.map((_, i) => i)).map((itemIndex, k) => (
              <li key={k} className={box(true)}>
                <span className="w-6 font-bold">{key?.order ? k + 1 : "•"}</span>
                <span className="flex-1">{items[itemIndex]}</span>
              </li>
            ))}
          </ol>
          {counts}
        </div>
      );
    }
    case "sorting": {
      const items = q.items ?? [];
      const categories = q.categories ?? [];
      const groups = key?.groups;
      return (
        <div className="space-y-2">
          {groups ? (
            <ul className="grid gap-3 sm:grid-cols-2">
              {categories.map((category, c) => (
                <li key={c} className={cn(box(true), "flex-col items-start")}>
                  <span className="font-semibold">{category}</span>
                  <span className="text-base">{items.filter((_, i) => groups[i] === c).join(", ")}</span>
                </li>
              ))}
            </ul>
          ) : (
            <>
              <p className="text-sm text-muted-foreground">{categories.join(" · ")}</p>
              <p className="text-lg">{items.join(" · ")}</p>
            </>
          )}
          {counts}
        </div>
      );
    }
    default: {
      const correct = new Set(key?.correct ?? []);
      return (
        <ul className="grid gap-3 sm:grid-cols-2">
          {(q.options ?? []).map((option, k) => (
            <li key={k} className={box(correct.has(k))}>
              <span className="font-bold">{LETTERS[k]}</span>
              <span className="flex-1">{option}</span>
              {key && correct.has(k) ? (
                <span className="flex items-center gap-1 text-sm font-medium">
                  <Check aria-hidden className="size-4" />
                  {r.correctAnswer}
                </span>
              ) : null}
              {tally ? <span className="text-sm text-muted-foreground">{fmt(r.chosen, { n: String(tally[k] ?? 0) })}</span> : null}
            </li>
          ))}
        </ul>
      );
    }
  }
}
