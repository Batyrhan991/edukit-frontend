import { Suspense } from "react";
import { StudentJoin } from "@/components/org/student-join";
import { LoadingPanel, StatePanel } from "@/components/state-panel";
import { getDictionary } from "@/i18n/dictionaries";
import { getMe } from "@/lib/api/server";

/** Вступление ученика в класс по коду, ссылке или QR (ADR-0084). Страница открыта без входа: гость создаёт аккаунт. */
export default async function JoinPage({ searchParams }: PageProps<"/[locale]/join">) {
  const { t } = await getDictionary();
  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-10 sm:px-6">
      <h1 className="text-3xl font-bold tracking-tight">{t.classes.join.title}</h1>
      <p className="mt-2 max-w-prose text-muted-foreground">{t.classes.join.intro}</p>
      <div className="mt-8">
        <Suspense fallback={<LoadingPanel label={t.states.loading} />}>
          <Join searchParams={searchParams} />
        </Suspense>
      </div>
    </div>
  );
}

async function Join({ searchParams }: { searchParams: PageProps<"/[locale]/join">["searchParams"] }) {
  const [{ locale, t }, params, me] = await Promise.all([getDictionary(), searchParams, getMe()]);
  const code = typeof params.code === "string" ? params.code.slice(0, 16) : "";
  if (me.ok && me.data.baseRole !== "Student") return <StatePanel variant="forbidden" title={t.classes.join.staffOnly} />;
  return <StudentJoin t={t.classes} locale={locale} initialCode={code} signedIn={me.ok} />;
}
