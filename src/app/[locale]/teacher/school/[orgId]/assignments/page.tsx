import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { AssignmentForm } from "@/components/org/assignment-forms";
import { LoadingPanel, StatePanel } from "@/components/state-panel";
import { getDictionary } from "@/i18n/dictionaries";
import { getAssignments, getMe, getMyOrganizations, getOrgAssignments } from "@/lib/api/server";
import { fmt, formatDateTime } from "@/lib/format";
import { canManageClasses } from "@/lib/organizations";

type Props = PageProps<"/[locale]/teacher/school/[orgId]/assignments">;

/** Задания школы (ADR-0089): учитель даёт задания по своей нагрузке и видит сдачу; директор и завуч с «классами» — все задания. */
export default async function AssignmentsPage({ params }: Props) {
  const { t } = await getDictionary();
  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-10 sm:px-6">
      <Suspense fallback={<LoadingPanel label={t.states.loading} />}>
        <Assignments params={params} />
      </Suspense>
    </div>
  );
}

async function Assignments({ params }: { params: Props["params"] }) {
  const { locale, t } = await getDictionary();
  const a = t.assignments;
  const { orgId } = await params;
  const [mine, me] = await Promise.all([getMyOrganizations(), getMe()]);
  if (!mine.ok || !me.ok) {
    if ((!mine.ok && mine.reason === "unauthorized") || (!me.ok && me.reason === "unauthorized")) redirect(`/${locale}/login?next=/${locale}/teacher/school/${orgId}/assignments`);
    return <StatePanel variant="error" title={t.auth.errors.unavailable} />;
  }
  const membership = mine.data.memberships.find((m) => m.organizationId === orgId);
  if (!membership) notFound();

  const [list, loads] = await Promise.all([getOrgAssignments(orgId), getAssignments(orgId, { teacherId: me.data.id })]);
  if (!list.ok) return <StatePanel variant="error" title={list.reason === "disabled" ? t.auth.errors.moduleDisabled : t.auth.errors.unavailable} />;
  const options = loads.ok ? loads.data.map((l) => ({ classId: l.classId, subjectId: l.subjectId, label: `${l.className} · ${l.subjectName}` })) : [];
  const kinds = a.kinds as Record<string, string>;
  const th = "border-b border-border px-3 py-2 text-left font-medium";
  const td = "border-b border-border px-3 py-2";

  return (
    <div className="space-y-8" data-testid="assignments-page">
      <Link className="text-sm text-primary underline-offset-4 hover:underline" href={`/${locale}/teacher/school?org=${orgId}`}>
        {a.back}
      </Link>
      <div>
        <h1 className="text-3xl font-bold tracking-tight">{a.title}</h1>
        <p className="mt-1 text-muted-foreground">{membership.name}</p>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">{a.intro}</p>
      </div>

      <section className="space-y-3 border border-border bg-card p-5" aria-labelledby="create-title">
        <h2 id="create-title" className="text-xl font-semibold">
          {a.create}
        </h2>
        {options.length > 0 ? <AssignmentForm t={a} quizLabels={t.quiz} locale={locale} orgId={orgId} loads={options} /> : <StatePanel variant="empty" title={a.noLoad} />}
      </section>

      <section className="space-y-3" aria-labelledby="list-title">
        <h2 id="list-title" className="text-xl font-semibold">
          {a.title}
        </h2>
        {canManageClasses(membership) ? <p className="text-sm text-muted-foreground">{a.managerNote}</p> : null}
        {list.data.length === 0 ? (
          <StatePanel variant="empty" title={a.none} />
        ) : (
          <div className="overflow-x-auto border border-border bg-card">
            <table className="w-full min-w-[640px] text-sm" data-testid="assignments-table">
              <thead>
                <tr>
                  <th className={th}>{a.columns.title}</th>
                  <th className={th}>{a.columns.class}</th>
                  <th className={th}>{a.columns.subject}</th>
                  <th className={th}>{a.columns.due}</th>
                  <th className={`${th} text-right`}>{a.columns.submitted}</th>
                </tr>
              </thead>
              <tbody>
                {list.data.map((x) => (
                  <tr key={x.id}>
                    <td className={td}>
                      <Link className="font-medium text-primary underline-offset-4 hover:underline" href={`/${locale}/teacher/school/${orgId}/assignments/${x.id}`}>
                        {x.title}
                      </Link>
                      <span className="block text-xs text-muted-foreground">{kinds[x.kind] ?? x.kind}</span>
                    </td>
                    <td className={td}>{x.className}</td>
                    <td className={td}>{x.subjectName}</td>
                    <td className={td}>{x.dueAt ? formatDateTime(x.dueAt, locale) : a.noDue}</td>
                    <td className={`${td} text-right tabular-nums`}>{fmt(a.submittedOf, { n: String(x.submitted), total: String(x.recipients) })}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
