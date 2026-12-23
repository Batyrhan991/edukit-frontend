import Link from "next/link";
import { Suspense } from "react";
import { LoadingPanel, StatePanel } from "@/components/state-panel";
import { JoinAssignment } from "@/components/student/join-assignment";
import { Button } from "@/components/ui/button";
import { getDictionary } from "@/i18n/dictionaries";
import { getMe } from "@/lib/api/server";

/** Задание по ссылке, QR или коду (ADR-0095). Гость сначала входит или создаёт аккаунт ученика и возвращается сюда. */
export default async function JoinPage({ searchParams }: PageProps<"/[locale]/join">) {
  const { t } = await getDictionary();
  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-10 sm:px-6">
      <h1 className="text-3xl font-bold tracking-tight">{t.assignments.join.title}</h1>
      <p className="mt-2 max-w-prose text-muted-foreground">{t.assignments.join.intro}</p>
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
  const j = t.assignments.join;
  const code = typeof params.code === "string" ? params.code.slice(0, 16) : "";
  if (me.ok) return me.data.baseRole === "Student" ? <JoinAssignment t={t.assignments} locale={locale} initialCode={code} /> : <StatePanel variant="forbidden" title={j.staffOnly} />;
  if (me.reason !== "unauthorized") return <StatePanel variant="error" title={me.reason === "disabled" ? t.auth.errors.moduleDisabled : t.auth.errors.unavailable} />;
  const next = encodeURIComponent(`/${locale}/join${code ? `?code=${encodeURIComponent(code)}` : ""}`);
  return (
    <div className="space-y-4 border border-border bg-card p-5" data-testid="join-guest">
      <h2 className="text-xl font-semibold">{j.guest}</h2>
      <p className="max-w-prose text-muted-foreground">{j.guestText}</p>
      <div className="flex flex-wrap gap-2">
        <Button asChild className="h-11">
          <Link href={`/${locale}/login?next=${next}`}>{j.login}</Link>
        </Button>
        <Button asChild variant="outline" className="h-11">
          <Link href={`/${locale}/register?role=student&next=${next}`}>{j.register}</Link>
        </Button>
      </div>
    </div>
  );
}
