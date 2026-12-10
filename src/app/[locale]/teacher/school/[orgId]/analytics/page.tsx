import { Download } from "lucide-react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { LoadingPanel, StatePanel } from "@/components/state-panel";
import { getDictionary } from "@/i18n/dictionaries";
import { getMyOrganizations, getSchoolAnalytics } from "@/lib/api/server";
import { fmt, formatDateTime } from "@/lib/format";
import { canManageClasses, gradeName } from "@/lib/organizations";

type Props = PageProps<"/[locale]/teacher/school/[orgId]/analytics">;

/** Аналитика директора (ADR-0088): «школа в цифрах» своей школы и выгрузка в Excel. Права проверяет сервер. */
export default async function AnalyticsPage({ params }: Props) {
  const { t } = await getDictionary();
  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-10 sm:px-6">
      <Suspense fallback={<LoadingPanel label={t.states.loading} />}>
        <Analytics params={params} />
      </Suspense>
    </div>
  );
}

function Stat({ label, value, testId }: { label: string; value: number | string; testId?: string }) {
  return (
    <div className="border border-border bg-card p-4" data-testid={testId}>
      <p className="text-3xl font-bold tabular-nums">{value}</p>
      <p className="mt-1 text-sm text-muted-foreground">{label}</p>
    </div>
  );
}

async function Analytics({ params }: { params: Props["params"] }) {
  const { locale, t } = await getDictionary();
  const a = t.analytics;
  const { orgId } = await params;
  const mine = await getMyOrganizations();
  if (!mine.ok) {
    if (mine.reason === "unauthorized") redirect(`/${locale}/login?next=/${locale}/teacher/school/${orgId}/analytics`);
    return <StatePanel variant="error" title={t.auth.errors.unavailable} />;
  }
  const membership = mine.data.memberships.find((m) => m.organizationId === orgId);
  if (!membership) notFound();
  if (!canManageClasses(membership)) return <StatePanel variant="forbidden" title={t.states.forbiddenTitle}>{a.forbidden}</StatePanel>;

  const result = await getSchoolAnalytics(orgId);
  if (!result.ok) return result.status === 403 ? <StatePanel variant="forbidden" title={t.states.forbiddenTitle}>{a.forbidden}</StatePanel> : <StatePanel variant="error" title={t.auth.errors.unavailable} />;
  const d = result.data;
  const th = "border-b border-border px-3 py-2 text-left font-medium";
  const td = "border-b border-border px-3 py-2";
  const num = `${td} text-right tabular-nums`;

  return (
    <div className="space-y-8" data-testid="analytics-page">
      <Link className="text-sm text-primary underline-offset-4 hover:underline" href={`/${locale}/teacher/school?org=${orgId}`}>
        {a.back}
      </Link>
      <div className="flex flex-wrap items-start justify-between gap-4 border border-border bg-card p-5">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">{a.title}</h1>
          <p className="mt-1 text-muted-foreground">{d.name}</p>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">{a.intro}</p>
          <p className="mt-1 text-xs text-muted-foreground">{fmt(a.generated, { date: formatDateTime(d.generatedAt, locale) })}</p>
        </div>
        <a
          href={`/api/v1/organizations/${orgId}/analytics.xlsx?locale=${locale}`}
          download
          className="inline-flex min-h-10 items-center gap-2 bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          data-testid="analytics-download"
        >
          <Download className="size-4" aria-hidden />
          {a.download}
        </a>
      </div>

      <section className="space-y-3" aria-labelledby="staff-title">
        <h2 id="staff-title" className="text-xl font-semibold">
          {a.staff}
        </h2>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Stat label={a.directors} value={d.directors} />
          <Stat label={a.deputies} value={d.deputies} />
          <Stat label={a.teachers} value={d.teachers} testId="stat-teachers" />
          <Stat label={a.staffInvites} value={d.pendingStaffInvites} />
        </div>
      </section>

      <section className="space-y-3" aria-labelledby="classes-stat-title">
        <h2 id="classes-stat-title" className="text-xl font-semibold">
          {a.classes}
        </h2>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
          <Stat label={a.activeClasses} value={d.activeClasses} />
          <Stat label={a.students} value={d.students} testId="stat-students" />
          <Stat label={a.archivedClasses} value={d.archivedClasses} />
          <Stat label={a.pendingRequests} value={d.pendingRequests} />
          <Stat label={a.openCodes} value={d.openStudentCodes} />
        </div>
      </section>

      {d.classes.length === 0 ? (
        <StatePanel variant="empty" title={a.none} />
      ) : (
        <>
          <section className="space-y-3" aria-labelledby="grades-title">
            <h2 id="grades-title" className="text-xl font-semibold">
              {a.gradesTitle}
            </h2>
            <div className="overflow-x-auto border border-border bg-card">
              <table className="w-full text-sm">
                <thead className="bg-muted">
                  <tr>
                    <th scope="col" className={th}>{a.grade}</th>
                    <th scope="col" className={`${th} text-right`}>{a.classesCount}</th>
                    <th scope="col" className={`${th} text-right`}>{a.studentsCount}</th>
                  </tr>
                </thead>
                <tbody>
                  {d.grades.map((g) => (
                    <tr key={String(g.grade)}>
                      <th scope="row" className={`${td} text-left font-medium`}>{gradeName(t.classes, Number(g.grade))}</th>
                      <td className={num}>{g.classes}</td>
                      <td className={num}>{g.students}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="space-y-3" aria-labelledby="classes-title">
            <h2 id="classes-title" className="text-xl font-semibold">
              {a.classesTitle}
            </h2>
            <div className="overflow-x-auto border border-border bg-card">
              <table className="w-full min-w-[560px] text-sm" data-testid="analytics-classes">
                <thead className="bg-muted">
                  <tr>
                    <th scope="col" className={th}>{a.class}</th>
                    <th scope="col" className={th}>{a.homeroom}</th>
                    <th scope="col" className={`${th} text-right`}>{a.studentsCount}</th>
                    <th scope="col" className={`${th} text-right`}>{a.requests}</th>
                    <th scope="col" className={`${th} text-right`}>{a.codes}</th>
                  </tr>
                </thead>
                <tbody>
                  {d.classes.map((c) => (
                    <tr key={c.name}>
                      <th scope="row" className={`${td} text-left font-medium`}>{c.name}</th>
                      <td className={td}>{c.homeroomName ?? "—"}</td>
                      <td className={num}>{c.students}</td>
                      <td className={num}>{c.pendingRequests}</td>
                      <td className={num}>{c.openCodes}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
