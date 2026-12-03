import Link from "next/link";
import { Suspense } from "react";
import { GameBuilder } from "@/components/games/game-builder";
import { LoadingPanel } from "@/components/state-panel";
import { getDictionary } from "@/i18n/dictionaries";
import { fmt } from "@/lib/format";
import { emptyQuestion, isGameType } from "@/lib/games";

/** Новая игра выбранного типа (?type=…; по умолчанию викторина). Сохраняется только по кнопке; права проверяет API. */
export default async function NewGamePage({ searchParams }: PageProps<"/[locale]/teacher/games/new">) {
  const { locale, t } = await getDictionary();
  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-10 sm:px-6">
      <Link className="text-sm text-primary underline-offset-4 hover:underline" href={`/${locale}/teacher/games`}>
        {t.games.backToGames}
      </Link>
      <Suspense fallback={<LoadingPanel label={t.states.loading} />}>
        <Builder searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Builder({ searchParams }: { searchParams: PageProps<"/[locale]/teacher/games/new">["searchParams"] }) {
  const { locale, t } = await getDictionary();
  const requested = (await searchParams).type;
  const type = isGameType(requested) ? requested : "quiz";
  return (
    <>
      <h1 className="mt-2 mb-6 text-3xl font-bold tracking-tight">{fmt(t.games.builder.newTitleOf, { type: t.games.types[type] })}</h1>
      <GameBuilder key={type} locale={locale} t={t.games} initial={{ type, title: "", questions: [emptyQuestion(type)] }} saved={null} />
    </>
  );
}
