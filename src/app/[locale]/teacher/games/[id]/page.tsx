import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { GameBuilder } from "@/components/games/game-builder";
import { LoadingPanel, StatePanel } from "@/components/state-panel";
import { getDictionary } from "@/i18n/dictionaries";
import { getGame } from "@/lib/api/server";
import { fmt } from "@/lib/format";
import { draftFromDefinition, isGameType } from "@/lib/games";

export default async function GamePage({ params }: PageProps<"/[locale]/teacher/games/[id]">) {
  const { locale, t } = await getDictionary();
  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-10 sm:px-6">
      <Link className="text-sm text-primary underline-offset-4 hover:underline" href={`/${locale}/teacher/games`}>
        {t.games.backToGames}
      </Link>
      <Suspense fallback={<LoadingPanel label={t.states.loading} />}>
        <Editor params={params} />
      </Suspense>
    </div>
  );
}

/** Своя игра с сервера; чужая или удалённая — «не найдена» (API отвечает 404). */
async function Editor({ params }: { params: PageProps<"/[locale]/teacher/games/[id]">["params"] }) {
  const { id } = await params;
  const { locale, t } = await getDictionary();
  const e = t.games.builder.errors;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return <StatePanel variant="error" title={e.notFound} />;
  const game = await getGame(id);
  if (!game.ok) {
    if (game.reason === "unauthorized") redirect(`/${locale}/login?next=/${locale}/teacher/games/${id}`);
    if (game.reason === "forbidden") return <StatePanel variant="forbidden" title={t.states.forbiddenTitle}>{e.forbidden}</StatePanel>;
    return <StatePanel variant="error" title={game.reason === "disabled" ? e.notFound : t.auth.errors.unavailable} />;
  }

  const type = game.data.type;
  if (!isGameType(type)) return <StatePanel variant="error" title={e.notFound} />;
  return (
    <>
      <h1 className="mt-2 mb-6 text-3xl font-bold tracking-tight">{t.games.builder.editTitle}</h1>
      <p className="-mt-4 mb-6 text-sm text-muted-foreground">{fmt(t.games.typeLabel, { type: t.games.types[type] })}</p>
      <GameBuilder
        locale={locale}
        t={t.games}
        initial={draftFromDefinition(type, game.data.title, game.data.definition)}
        saved={{ id: game.data.id, version: Number(game.data.version) }}
      />
    </>
  );
}
