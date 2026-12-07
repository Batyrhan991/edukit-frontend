import { Gamepad2, Plus, Sparkles } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { GameRowActions } from "@/components/games/start-room";
import { LoadingPanel, StatePanel } from "@/components/state-panel";
import { Button } from "@/components/ui/button";
import { getDictionary } from "@/i18n/dictionaries";
import { listGames, listGameSessions } from "@/lib/api/server";
import { fmt, formatDateTime } from "@/lib/format";
import { GAME_TYPES, isGameType } from "@/lib/games";

export default async function GamesPage() {
  const { locale, t } = await getDictionary();
  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-10 sm:px-6">
      <Link className="text-sm text-primary underline-offset-4 hover:underline" href={`/${locale}/teacher`}>
        {t.games.back}
      </Link>
      <div className="mt-2 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">{t.games.title}</h1>
          <p className="mt-2 max-w-prose text-muted-foreground">{t.games.intro}</p>
        </div>
      </div>
      <div className="mt-6">
        <Button asChild>
          <Link href={`/${locale}/teacher/games/ai`}>
            <Sparkles aria-hidden />
            {t.games.ai.link}
          </Link>
        </Button>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2" role="group" aria-label={t.games.create}>
        <span className="text-sm font-medium">{t.games.create}</span>
        {GAME_TYPES.map((type) => (
          <Button key={type} asChild variant="outline">
            <Link href={`/${locale}/teacher/games/new?type=${type}`}>
              <Plus aria-hidden />
              {t.games.types[type]}
            </Link>
          </Button>
        ))}
      </div>
      <div className="mt-8 space-y-10">
        <Suspense fallback={<LoadingPanel label={t.states.loading} />}>
          <Games />
        </Suspense>
      </div>
    </div>
  );
}

/** Права и флаг модуля проверяет API: без сессии — на вход, ученик — 403, модуль выключен — 404. */
async function Games() {
  const { locale, t } = await getDictionary();
  const g = t.games;
  const [games, rooms] = await Promise.all([listGames(), listGameSessions()]);
  if (!games.ok) {
    if (games.reason === "unauthorized") redirect(`/${locale}/login?next=/${locale}/teacher/games`);
    if (games.reason === "forbidden") return <StatePanel variant="forbidden" title={t.states.forbiddenTitle}>{g.builder.errors.forbidden}</StatePanel>;
    return <StatePanel variant="error" title={games.reason === "disabled" ? g.builder.errors.disabled : t.auth.errors.unavailable} />;
  }

  return (
    <>
      {games.data.items.length === 0 ? (
        <StatePanel variant="empty" title={g.empty} />
      ) : (
        <ul className="divide-y divide-border border border-border bg-card">
          {games.data.items.map((game) => (
            <li key={game.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:justify-between">
              <div className="flex min-w-0 gap-3">
                <Gamepad2 aria-hidden className="mt-1 size-5 shrink-0 text-primary" />
                <div className="min-w-0">
                  <Link href={`/${locale}/teacher/games/${game.id}`} className="font-semibold underline-offset-4 hover:underline">
                    {game.title}
                  </Link>
                  <p className="text-sm text-muted-foreground">
                    {isGameType(game.type) ? `${g.types[game.type]} · ` : null}
                    {fmt(g.questionsCount, { n: String(game.questionCount) })} · {fmt(g.updated, { date: formatDateTime(game.updatedAt, locale) })}
                  </p>
                </div>
              </div>
              {isGameType(game.type) ? <GameRowActions id={game.id} title={game.title} type={game.type} locale={locale} t={g} /> : null}
            </li>
          ))}
        </ul>
      )}
      {rooms.ok ? (
        <section className="space-y-3">
          <h2 className="text-xl font-semibold">{g.roomsTitle}</h2>
          {rooms.data.length === 0 ? (
            <p className="text-sm text-muted-foreground">{g.roomsEmpty}</p>
          ) : (
            <ul className="divide-y divide-border border border-border bg-card">
              {rooms.data.map((room) => (
                <li key={room.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                  <div>
                    <p className="font-medium">{room.title}</p>
                    <p className="text-sm text-muted-foreground">
                      {g.states[room.state as keyof typeof g.states] ?? room.state} · {fmt(g.players, { n: String(room.participantCount) })} · {formatDateTime(room.createdAt, locale)}
                      {room.homeworkUntil ? ` · ${fmt(g.room.homeworkUntil, { date: formatDateTime(room.homeworkUntil, locale) })}` : null}
                    </p>
                  </div>
                  <Button asChild variant="outline">
                    <Link href={`/${locale}/teacher/games/rooms/${room.id}`}>{g.openRoom}</Link>
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}
    </>
  );
}
