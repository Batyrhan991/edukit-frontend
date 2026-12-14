import Link from "next/link";
import { CalendarDays, ChartColumn, ClipboardList } from "lucide-react";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ClassCreateForm } from "@/components/org/class-forms";
import { RosterImport } from "@/components/org/roster-import";
import { InviteForm, InviteList, JoinForm, RequestForm, StaffList } from "@/components/org/school-forms";
import { LoadingPanel, StatePanel } from "@/components/state-panel";
import { getDictionary } from "@/i18n/dictionaries";
import { getMyOrganizations, getOrgClasses, getOrgInvites, getOrgMembers, getSystemInfo, type MyOrganizations } from "@/lib/api/server";
import { fmt, formatDate } from "@/lib/format";
import { canInviteTeachers, canManageClasses, canSeeStaff, gradeName } from "@/lib/organizations";

type SearchParams = PageProps<"/[locale]/teacher/school">["searchParams"];

/** «Моя школа» (ADR-0083): вступление по коду, заявка директора, сотрудники и приглашения. Права проверяет сервер. */
export default async function SchoolPage({ searchParams }: PageProps<"/[locale]/teacher/school">) {
  const { locale, t } = await getDictionary();
  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-10 sm:px-6">
      <Link className="text-sm text-primary underline-offset-4 hover:underline" href={`/${locale}/teacher`}>
        {t.org.back}
      </Link>
      <h1 className="mt-2 text-3xl font-bold tracking-tight">{t.org.title}</h1>
      <p className="mt-2 max-w-prose text-muted-foreground">{t.org.intro}</p>
      <div className="mt-8">
        <Suspense fallback={<LoadingPanel label={t.states.loading} />}>
          <School searchParams={searchParams} />
        </Suspense>
      </div>
    </div>
  );
}

async function School({ searchParams }: { searchParams: SearchParams }) {
  const { locale, t } = await getDictionary();
  const params = await searchParams;
  const code = typeof params.code === "string" ? params.code.slice(0, 16) : "";
  const mine = await getMyOrganizations();
  if (!mine.ok) {
    if (mine.reason === "unauthorized") redirect(`/${locale}/login?next=/${locale}/teacher/school${code ? `?code=${encodeURIComponent(code)}` : ""}`);
    if (mine.reason === "forbidden") return <StatePanel variant="forbidden" title={t.states.forbiddenTitle}>{t.org.errors.forbidden}</StatePanel>;
    return <StatePanel variant="error" title={mine.reason === "disabled" ? t.auth.errors.moduleDisabled : t.auth.errors.unavailable} />;
  }

  const { memberships, requests } = mine.data;
  const current = memberships.find((m) => m.organizationId === params.org) ?? memberships[0];
  const pending = requests.some((r) => r.status === "pending");
  return (
    <div className="space-y-10">
      {memberships.length > 1 ? <Switcher data={mine.data} currentId={current?.organizationId ?? ""} locale={locale} label={t.org.switchLabel} /> : null}
      {current ? (
        <Suspense fallback={<LoadingPanel label={t.states.loading} />}>
          <Organization membership={current} />
        </Suspense>
      ) : null}
      <JoinForm t={t.org} initialCode={code} />
      {memberships.length === 0 && !pending ? <RequestForm t={t.org} /> : null}
      {requests.length > 0 ? (
        <section className="space-y-3" aria-labelledby="requests-title">
          <h2 id="requests-title" className="text-lg font-semibold">
            {t.org.myRequests}
          </h2>
          <ul className="divide-y divide-border border border-border bg-card" data-testid="org-requests">
            {requests.map((r) => (
              <li key={r.id} className="space-y-1 p-4">
                <p className="font-medium">{r.name}</p>
                <p className="text-sm text-muted-foreground">
                  {(t.org.statuses as Record<string, string>)[r.status] ?? r.status} · {formatDate(r.createdAt, locale)} · {fmt(t.admin.organizations.bin, { bin: r.bin })}
                </p>
                {r.reviewNote ? <p className="text-sm text-destructive">{fmt(t.org.reason, { note: r.reviewNote })}</p> : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

function Switcher({ data, currentId, locale, label }: { data: MyOrganizations; currentId: string; locale: string; label: string }) {
  return (
    <nav className="flex flex-wrap gap-2" aria-label={label}>
      {data.memberships.map((m) => (
        <Link
          key={m.organizationId}
          href={`/${locale}/teacher/school?org=${m.organizationId}`}
          aria-current={m.organizationId === currentId ? "page" : undefined}
          className={`border px-3 py-1.5 text-sm ${m.organizationId === currentId ? "border-primary bg-primary text-primary-foreground" : "border-border"}`}
        >
          {m.name}
        </Link>
      ))}
    </nav>
  );
}

async function Organization({ membership }: { membership: MyOrganizations["memberships"][number] }) {
  const { locale, t } = await getDictionary();
  const o = t.org;
  const id = membership.organizationId;
  const staff = canSeeStaff(membership);
  const invite = canInviteTeachers(membership);
  const [members, invites, info] = await Promise.all([staff ? getOrgMembers(id) : null, invite ? getOrgInvites(id) : null, getSystemInfo()]);
  const assignmentsOn = info.ok && info.data.features.assignments === true;
  const importKinds = [...(invite ? (["teachers"] as const) : []), ...(canManageClasses(membership) ? (["students"] as const) : [])];
  return (
    <section className="space-y-6" aria-labelledby="org-title" data-testid="org-current">
      <div className="border border-border bg-card p-5">
        <h2 id="org-title" className="text-2xl font-bold">
          {membership.name}
        </h2>
        <p className="mt-1 text-muted-foreground">{fmt(o.yourRole, { role: (o.roles as Record<string, string>)[membership.role] ?? membership.role })}</p>
        <Link href={`/${locale}/teacher/school/${id}/schedule`} className="mt-3 inline-flex min-h-10 items-center gap-2 border border-border px-3 text-sm font-medium hover:bg-muted" data-testid="open-schedule">
          <CalendarDays className="size-4" aria-hidden />
          {t.schedule.open}
        </Link>
        {assignmentsOn ? (
          <Link href={`/${locale}/teacher/school/${id}/assignments`} className="mt-3 ml-2 inline-flex min-h-10 items-center gap-2 border border-border px-3 text-sm font-medium hover:bg-muted" data-testid="open-assignments">
            <ClipboardList className="size-4" aria-hidden />
            {t.assignments.open}
          </Link>
        ) : null}
        {canManageClasses(membership) ? (
          <Link href={`/${locale}/teacher/school/${id}/analytics`} className="mt-3 ml-2 inline-flex min-h-10 items-center gap-2 border border-border px-3 text-sm font-medium hover:bg-muted" data-testid="open-analytics">
            <ChartColumn className="size-4" aria-hidden />
            {t.analytics.open}
          </Link>
        ) : null}
      </div>
      <Suspense fallback={<LoadingPanel label={t.states.loading} />}>
        <Classes membership={membership} />
      </Suspense>
      {members ? (
        <div className="space-y-3">
          <h3 className="text-lg font-semibold">{o.staff}</h3>
          {members.ok ? <StaffList t={o} orgId={id} me={membership} members={members.data} /> : <StatePanel variant="error" title={t.auth.errors.unavailable} />}
        </div>
      ) : null}
      {importKinds.length > 0 ? <RosterImport t={t.roster} orgId={id} locale={locale} kinds={importKinds} /> : null}
      {invite ? <InviteForm t={o} orgId={id} locale={locale} isDirector={membership.role === "director"} /> : null}
      {invites ? (
        <div className="space-y-3">
          <h3 className="text-lg font-semibold">{o.invites}</h3>
          {invites.ok ? <InviteList t={o} orgId={id} locale={locale} invites={invites.data} /> : <StatePanel variant="error" title={t.auth.errors.unavailable} />}
        </div>
      ) : null}
    </section>
  );
}

/** Классы школы (ADR-0084): директор и завуч видят все, учитель — свои; архив — свёрнутым списком. */
async function Classes({ membership }: { membership: MyOrganizations["memberships"][number] }) {
  const { locale, t } = await getDictionary();
  const c = t.classes;
  const id = membership.organizationId;
  const manage = canManageClasses(membership);
  const [active, archived] = await Promise.all([getOrgClasses(id), manage ? getOrgClasses(id, true) : null]);
  const row = (k: { id: string; name: string; grade: number | string; homeroomName: string | null; students: number | string; pendingRequests: number | string }) => (
    <li key={k.id}>
      <Link href={`/${locale}/teacher/school/${id}/classes/${k.id}`} className="flex min-h-14 flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 hover:bg-muted focus-visible:bg-muted">
        <span className="text-lg font-semibold">{k.name}</span>
        <span className="text-sm text-muted-foreground">{fmt(c.gradeLabel, { grade: gradeName(c, Number(k.grade)) })}</span>
        <span className="text-sm text-muted-foreground">{k.homeroomName ?? c.noHomeroom}</span>
        <span className="ml-auto text-sm">{fmt(c.studentsCount, { count: String(k.students) })}</span>
        {Number(k.pendingRequests) > 0 ? <span className="border border-warning px-2 py-0.5 text-xs text-warning">{fmt(c.pending, { count: String(k.pendingRequests) })}</span> : null}
      </Link>
    </li>
  );
  return (
    <div className="space-y-3" data-testid="org-classes">
      <h3 className="text-lg font-semibold">{c.title}</h3>
      {!active.ok ? (
        <StatePanel variant="error" title={t.auth.errors.unavailable} />
      ) : active.data.length === 0 ? (
        <StatePanel variant="empty" title={membership.role === "teacher" ? c.noneTeacher : c.none} />
      ) : (
        <ul className="divide-y divide-border border border-border bg-card" data-testid="class-list">
          {active.data.map(row)}
        </ul>
      )}
      {manage ? <ClassCreateForm t={c} orgId={id} /> : null}
      {archived?.ok && archived.data.length > 0 ? (
        <details className="border border-border bg-card">
          <summary className="cursor-pointer px-4 py-3 text-sm font-medium">{fmt(c.showArchive, { count: String(archived.data.length) })}</summary>
          <ul className="divide-y divide-border border-t border-border">{archived.data.map(row)}</ul>
        </details>
      ) : null}
    </div>
  );
}
