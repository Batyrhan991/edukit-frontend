import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { LogoutButton } from "@/components/auth/account-actions";
import { LoadingPanel, StatePanel } from "@/components/state-panel";
import { Button } from "@/components/ui/button";
import { getDictionary } from "@/i18n/dictionaries";
import { getMe, getMyAssignments, getMyClasses } from "@/lib/api/server";
import { fmt, formatDate, formatDateTime } from "@/lib/format";

/** Кабинет ученика (ADR-0084, ADR-0089): мои задания, мои классы и заявки, вступление по коду. Оценки — дальше в этапе 8. */
export default async function StudentPage({ searchParams }: PageProps<"/[locale]/student">) {
  const { t } = await getDictionary();
  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6">
      <Suspense fallback={<LoadingPanel label={t.states.loading} />}>
        <StudentHome searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function StudentHome({ searchParams }: { searchParams: PageProps<"/[locale]/student">["searchParams"] }) {
  const { locale, t } = await getDictionary();
  const s = t.classes.student;
  const a = t.assignments;
  const me = await getMe();
  if (!me.ok) {
    if (me.reason === "unauthorized") redirect(`/${locale}/login?next=/${locale}/student`);
    return <StatePanel variant="error" title={me.reason === "disabled" ? t.auth.errors.moduleDisabled : t.auth.errors.unavailable} />;
  }

  if (me.data.baseRole !== "Student") redirect(`/${locale}/teacher`);
  const [classes, assignments, params] = await Promise.all([getMyClasses(), getMyAssignments(), searchParams]);
  const status = params.status === "joined" ? t.classes.join.joined : params.status === "requested" ? t.classes.join.requested : null;
  const statuses = s.statuses as Record<string, string>;
  return (
    <section className="space-y-8" aria-labelledby="student-title">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-muted-foreground">{s.title}</p>
          <h1 id="student-title" className="text-3xl font-bold tracking-tight">
            {fmt(s.greeting, { name: me.data.firstName })}
          </h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline">
            <Link href={`/${locale}/settings/sessions`}>{s.sessions}</Link>
          </Button>
          <LogoutButton label={s.logout} locale={locale} />
        </div>
      </div>
      {status ? <StatePanel variant="success" title={status} /> : null}
      {/* Модуль заданий выключен (404) — раздела нет. */}
      {assignments.ok || assignments.reason !== "disabled" ? (
        <div className="space-y-3">
          <h2 className="text-lg font-semibold">{a.student.title}</h2>
          {!assignments.ok ? (
            <StatePanel variant="error" title={t.auth.errors.unavailable} />
          ) : assignments.data.length === 0 ? (
            <StatePanel variant="empty" title={a.student.none} />
          ) : (
            <ul className="divide-y divide-border border border-border bg-card" data-testid="student-assignments">
              {assignments.data.map((x) => (
                <li key={x.id}>
                  <Link className="flex flex-wrap items-center gap-x-3 gap-y-1 p-4 hover:bg-muted" href={`/${locale}/student/assignments/${x.id}`}>
                    <span className="font-semibold text-primary">{x.title}</span>
                    <span className="text-sm text-muted-foreground">{x.subjectName}</span>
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
      ) : null}
      <div className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-lg font-semibold">{s.myClasses}</h2>
          <Link className="inline-flex min-h-11 items-center text-sm text-primary underline-offset-4 hover:underline" href={`/${locale}/join`}>
            {s.joinLink}
          </Link>
        </div>
        {!classes.ok ? (
          <StatePanel variant="error" title={classes.reason === "disabled" ? t.auth.errors.moduleDisabled : t.auth.errors.unavailable} />
        ) : classes.data.length === 0 ? (
          <StatePanel variant="empty" title={s.none} />
        ) : (
          <ul className="divide-y divide-border border border-border bg-card" data-testid="student-classes">
            {classes.data.map((c) => (
              <li key={`${c.classId}-${c.status}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 p-4">
                <span className="text-lg font-semibold">{c.className}</span>
                <span className="text-muted-foreground">{c.schoolName}</span>
                <span
                  className={`ml-auto border px-2 py-0.5 text-xs ${c.status === "member" ? "border-success text-success" : c.status === "rejected" ? "border-destructive text-destructive" : "border-warning text-warning"}`}
                >
                  {statuses[c.status] ?? c.status} · {fmt(s.since, { date: formatDate(c.since, locale) })}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
