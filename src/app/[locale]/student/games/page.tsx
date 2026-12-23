import Link from "next/link";
import { Suspense } from "react";
import { LoadingPanel, StatePanel } from "@/components/state-panel";
import { StudentCabinet } from "@/components/student/student-cabinet";
import { Button } from "@/components/ui/button";
import { getDictionary } from "@/i18n/dictionaries";
import { getMyGames } from "@/lib/api/server";
import { fmt, formatDateTime } from "@/lib/format";

/** Кабинет ученика, вкладка «История игр» (ADR-0097): комнаты, куда ученик вошёл под своим аккаунтом. */
export default async function StudentGamesPage() {
  const { t } = await getDictionary();
  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6">
      <Suspense fallback={<LoadingPanel label={t.states.loading} />}>
        <StudentCabinet tab="games">
          <Games />
        </StudentCabinet>
      </Suspense>
    </div>
  );
}

async function Games() {
  const [{ locale, t }, games] = await Promise.all([getDictionary(), getMyGames()]);
  const g = t.student.games;
  if (!games.ok) return <StatePanel variant="error" title={games.reason === "disabled" ? t.auth.errors.moduleDisabled : t.auth.errors.unavailable} />;
  const types = t.games.types as Record<string, string>;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">{g.title}</h2>
          <p className="max-w-prose text-sm text-muted-foreground">{g.intro}</p>
        </div>
        <Button asChild variant="outline">
          <Link href={`/${locale}/play`}>{g.join}</Link>
        </Button>
      </div>
      {games.data.length === 0 ? (
        <StatePanel variant="empty" title={g.none} />
      ) : (
        <ul className="divide-y divide-border border border-border bg-card" data-testid="student-games">
          {games.data.map((x) => (
            <li key={x.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 p-4">
              <div className="min-w-0">
                <p className="break-words font-semibold">{x.title}</p>
                <p className="text-sm text-muted-foreground">
                  {types[x.type] ?? x.type} · {formatDateTime(x.playedAt, locale)} · {fmt(g.nickname, { name: x.nickname })}
                </p>
              </div>
              <dl className="flex gap-6 text-sm tabular-nums">
                {[
                  [g.columns.score, String(x.score)],
                  [g.columns.correct, fmt(g.of, { n: String(x.correct), total: String(x.questions) })],
                  [g.columns.place, x.state === "finished" ? fmt(g.of, { n: String(x.rank), total: String(x.players) }) : g.notFinished],
                ].map(([label, value]) => (
                  <div key={label}>
                    <dt className="text-xs text-muted-foreground">{label}</dt>
                    <dd className="font-semibold">{value}</dd>
                  </div>
                ))}
              </dl>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
