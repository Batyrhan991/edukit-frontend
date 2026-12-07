import { redirect } from "next/navigation";
import { Suspense } from "react";
import { HostRoom } from "@/components/games/host-room";
import { LoadingPanel, StatePanel } from "@/components/state-panel";
import { getDictionary } from "@/i18n/dictionaries";
import { getGameSession } from "@/lib/api/server";
import type { HostState } from "@/lib/games";

export default async function RoomPage({ params }: PageProps<"/[locale]/teacher/games/rooms/[id]">) {
  const { t } = await getDictionary();
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6">
      <Suspense fallback={<LoadingPanel label={t.states.loading} />}>
        <Room params={params} />
      </Suspense>
    </div>
  );
}

/** Экран учителя: первый снимок — с сервера, дальше обновления приходят в браузер (SignalR или опрос). */
async function Room({ params }: { params: PageProps<"/[locale]/teacher/games/rooms/[id]">["params"] }) {
  const { id } = await params;
  const { locale, t } = await getDictionary();
  if (!/^[0-9a-f-]{36}$/i.test(id)) return <StatePanel variant="error" title={t.games.room.notFound} />;
  const room = await getGameSession(id);
  if (!room.ok) {
    if (room.reason === "unauthorized") redirect(`/${locale}/login?next=/${locale}/teacher/games/rooms/${id}`);
    if (room.reason === "forbidden") return <StatePanel variant="forbidden" title={t.states.forbiddenTitle}>{t.games.builder.errors.forbidden}</StatePanel>;
    return <StatePanel variant="error" title={room.reason === "disabled" ? t.games.room.notFound : t.auth.errors.unavailable} />;
  }

  return <HostRoom id={id} locale={locale} t={t.games} errors={t.quiz.errors} initial={room.data as HostState} />;
}
