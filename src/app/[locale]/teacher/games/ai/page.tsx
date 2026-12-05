import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { GameAi } from "@/components/games/game-ai";
import { LoadingPanel, StatePanel } from "@/components/state-panel";
import { getDictionary } from "@/i18n/dictionaries";
import { getCredits } from "@/lib/api/server";
import { isGameType } from "@/lib/games";

/** Игра от AI (ADR-0080; ?type=… — вид игры по умолчанию). Права, флаг и кредиты проверяет API. */
export default async function GameAiPage({ searchParams }: PageProps<"/[locale]/teacher/games/ai">) {
  const { locale, t } = await getDictionary();
  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-10 sm:px-6">
      <Link className="text-sm text-primary underline-offset-4 hover:underline" href={`/${locale}/teacher/games`}>
        {t.games.ai.back}
      </Link>
      <h1 className="mt-2 text-3xl font-bold tracking-tight">{t.games.ai.title}</h1>
      <p className="mt-2 max-w-prose text-muted-foreground">{t.games.ai.intro}</p>
      <div className="mt-8">
        <Suspense fallback={<LoadingPanel label={t.states.loading} />}>
          <Generator searchParams={searchParams} />
        </Suspense>
      </div>
    </div>
  );
}

async function Generator({ searchParams }: { searchParams: PageProps<"/[locale]/teacher/games/ai">["searchParams"] }) {
  const { locale, t } = await getDictionary();
  const requested = (await searchParams).type;
  const credits = await getCredits();
  if (!credits.ok) {
    if (credits.reason === "unauthorized") redirect(`/${locale}/login?next=/${locale}/teacher/games/ai`);
    if (credits.reason === "forbidden") return <StatePanel variant="forbidden" title={t.states.forbiddenTitle}>{t.quiz.errors.forbidden}</StatePanel>;
    return <StatePanel variant="error" title={credits.reason === "disabled" ? t.quiz.errors.disabled : t.auth.errors.unavailable} />;
  }

  return <GameAi t={t.games} shared={t.quiz} locale={locale} initialCredits={credits.data} initialType={isGameType(requested) ? requested : "quiz"} />;
}
