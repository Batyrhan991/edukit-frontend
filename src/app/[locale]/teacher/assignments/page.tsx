import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AssignmentForm } from "@/components/assignments/assignment-forms";
import { LoadingPanel, StatePanel } from "@/components/state-panel";
import { getDictionary } from "@/i18n/dictionaries";
import { getAssignments, getMe } from "@/lib/api/server";
import { fmt, formatDateTime } from "@/lib/format";

/** Задания учителя (ADR-0089, ADR-0095): новое задание и свои задания со сдачей. */
export default async function AssignmentsPage() {
  const { t } = await getDictionary();
  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-10 sm:px-6">
      <Suspense fallback={<LoadingPanel label={t.states.loading} />}>
        <Assignments />
      </Suspense>
    </div>
  );
}

async function Assignments() {
  const { locale, t } = await getDictionary();
  const a = t.assignments;
  const [me, list] = await Promise.all([getMe(), getAssignments()]);
  if (!me.ok) {
    if (me.reason === "unauthorized") redirect(`/${locale}/login?next=/${locale}/teacher/assignments`);
    return <StatePanel variant="error" title={t.auth.errors.unavailable} />;
  }
  if (me.data.baseRole === "Student") redirect(`/${locale}/student`);
  if (!list.ok) return <StatePanel variant="error" title={list.reason === "disabled" ? t.auth.errors.moduleDisabled : t.auth.errors.unavailable} />;
  const kinds = a.kinds as Record<string, string>;
  const th = "border-b border-border px-3 py-2 text-left font-medium";
  const td = "border-b border-border px-3 py-2";

  return (
    <div className="space-y-8" data-testid="assignments-page">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">{a.title}</h1>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">{a.intro}</p>
      </div>

      <section className="space-y-3 border border-border bg-card p-5" aria-labelledby="create-title">
        <h2 id="create-title" className="text-xl font-semibold">
          {a.create}
        </h2>
        <AssignmentForm t={a} quizLabels={t.quiz} locale={locale} />
      </section>

      <section className="space-y-3" aria-labelledby="list-title">
        <h2 id="list-title" className="text-xl font-semibold">
          {a.title}
        </h2>
        {list.data.length === 0 ? (
          <StatePanel variant="empty" title={a.none} />
        ) : (
          <div className="overflow-x-auto border border-border bg-card">
            <table className="w-full min-w-[640px] text-sm" data-testid="assignments-table">
              <thead>
                <tr>
                  <th className={th}>{a.columns.title}</th>
                  <th className={th}>{a.columns.subject}</th>
                  <th className={th}>{a.columns.due}</th>
                  <th className={`${th} text-right`}>{a.columns.submitted}</th>
                </tr>
              </thead>
              <tbody>
                {list.data.map((x) => (
                  <tr key={x.id}>
                    <td className={td}>
                      <Link className="font-medium text-primary underline-offset-4 hover:underline" href={`/${locale}/teacher/assignments/${x.id}`}>
                        {x.title}
                      </Link>
                      <span className="block text-xs text-muted-foreground">{kinds[x.kind] ?? x.kind}</span>
                    </td>
                    <td className={td}>{x.subject}</td>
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
