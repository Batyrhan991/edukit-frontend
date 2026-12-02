import Link from "next/link";
import { QuizBuilder } from "@/components/games/quiz-builder";
import { getDictionary } from "@/i18n/dictionaries";
import { emptyQuestion } from "@/lib/games";

/** Новая викторина: сохраняется на сервере только по кнопке; права проверяет API при сохранении. */
export default async function NewGamePage() {
  const { locale, t } = await getDictionary();
  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-10 sm:px-6">
      <Link className="text-sm text-primary underline-offset-4 hover:underline" href={`/${locale}/teacher/games`}>
        {t.games.backToGames}
      </Link>
      <h1 className="mt-2 mb-6 text-3xl font-bold tracking-tight">{t.games.builder.newTitle}</h1>
      <QuizBuilder locale={locale} t={t.games} initial={{ title: "", questions: [emptyQuestion()] }} saved={null} />
    </div>
  );
}
