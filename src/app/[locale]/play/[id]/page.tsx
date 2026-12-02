import { Suspense } from "react";
import { PlayerRoom } from "@/components/games/player-room";
import { LoadingPanel, StatePanel } from "@/components/state-panel";
import { getDictionary } from "@/i18n/dictionaries";

/** Экран участника: токен хранится во вкладке, права проверяет API по заголовку X-Game-Token. */
export default async function PlayerPage({ params }: PageProps<"/[locale]/play/[id]">) {
  const { t } = await getDictionary();
  return (
    <div className="mx-auto w-full max-w-xl px-4 py-6">
      <Suspense fallback={<LoadingPanel label={t.states.loading} />}>
        <Player params={params} />
      </Suspense>
    </div>
  );
}

async function Player({ params }: { params: PageProps<"/[locale]/play/[id]">["params"] }) {
  const { id } = await params;
  const { locale, t } = await getDictionary();
  if (!/^[0-9a-f-]{36}$/i.test(id)) return <StatePanel variant="error" title={t.games.play.lost} />;
  return <PlayerRoom id={id} locale={locale} t={t.games.play} loading={t.states.loading} />;
}
