import Link from "next/link";
import { Suspense } from "react";
import { LoadingPanel, StatePanel } from "@/components/state-panel";
import { JoinAssignment } from "@/components/student/join-assignment";
import { StudentCabinet } from "@/components/student/student-cabinet";
import { getDictionary } from "@/i18n/dictionaries";
import { getMyAssignments } from "@/lib/api/server";
import { fmt, formatDateTime } from "@/lib/format";

/** Кабинет ученика, вкладка «Задания» (ADR-0095, ADR-0097): открыть по коду и мои задания. */
export default async function StudentPage() {
  const { t } = await getDictionary();
  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6">
      <Suspense fallback={<LoadingPanel label={t.states.loading} />}>
        <StudentCabinet tab="assignments">
          <Assignments />
        </StudentCabinet>
      </Suspense>
    </div>
  );
}

async function Assignments() {
  const [{ locale, t }, assignments] = await Promise.all([getDictionary(), getMyAssignments()]);
  const a = t.assignments;
  if (!assignments.ok) return <StatePanel variant="error" title={assignments.reason === "disabled" ? t.auth.errors.moduleDisabled : t.auth.errors.unavailable} />;
  return (
    <div className="space-y-6">
      <JoinAssignment t={a} locale={locale} />
      <div className="space-y-3">
        <h2 className="text-lg font-semibold">{a.student.title}</h2>
        {assignments.data.length === 0 ? (
          <StatePanel variant="empty" title={a.student.none} />
        ) : (
          <ul className="divide-y divide-border border border-border bg-card" data-testid="student-assignments">
            {assignments.data.map((x) => (
              <li key={x.id}>
                <Link className="flex flex-wrap items-center gap-x-3 gap-y-1 p-4 hover:bg-muted" href={`/${locale}/student/assignments/${x.id}`}>
                  <span className="font-semibold text-primary">{x.title}</span>
                  <span className="text-sm text-muted-foreground">{x.subject}</span>
                  <span className={`text-sm ${x.overdue ? "text-destructive" : "text-muted-foreground"}`}>
                    {x.dueAt ? fmt(a.student.due, { date: formatDateTime(x.dueAt, locale) }) : a.student.noDue}
                  </span>
                  {x.score === null ? null : <span className="ml-auto text-sm font-semibold tabular-nums">{fmt(a.grade.of, { n: String(x.score), max: String(x.maxScore) })}</span>}
                  <span className={`${x.score === null ? "ml-auto " : ""}border border-border px-2 py-0.5 text-xs`}>{(a.statuses as Record<string, string>)[x.status] ?? x.status}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
