import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { ClassInviteForm, ClassInviteList, ClassSettings, HomeroomForm, RequestList, StudentList } from "@/components/org/class-forms";
import { LoadingPanel, StatePanel } from "@/components/state-panel";
import { getDictionary } from "@/i18n/dictionaries";
import { getClassInvites, getClassRequests, getClassStudents, getMyOrganizations, getOrgClasses, getOrgMembers } from "@/lib/api/server";
import { fmt } from "@/lib/format";
import { canAssignHomeroom, canManageClasses, gradeName } from "@/lib/organizations";

type Params = PageProps<"/[locale]/teacher/school/[orgId]/classes/[classId]">["params"];

/** Класс (ADR-0084): ученики, коды и QR, заявки, руководитель, настройки. Что можно — решает сервер; сайт лишь прячет лишнее. */
export default async function ClassPage({ params }: PageProps<"/[locale]/teacher/school/[orgId]/classes/[classId]">) {
  const { t } = await getDictionary();
  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-10 sm:px-6">
      <Suspense fallback={<LoadingPanel label={t.states.loading} />}>
        <SchoolClass params={params} />
      </Suspense>
    </div>
  );
}

async function SchoolClass({ params }: { params: Params }) {
  const { locale, t } = await getDictionary();
  const c = t.classes;
  const { orgId, classId } = await params;
  const mine = await getMyOrganizations();
  if (!mine.ok) {
    if (mine.reason === "unauthorized") redirect(`/${locale}/login?next=/${locale}/teacher/school/${orgId}/classes/${classId}`);
    return <StatePanel variant="error" title={t.auth.errors.unavailable} />;
  }

  const membership = mine.data.memberships.find((m) => m.organizationId === orgId);
  if (!membership) notFound();
  const manage = canManageClasses(membership);
  const [active, archived] = await Promise.all([getOrgClasses(orgId), getOrgClasses(orgId, true)]);
  const all = [...(active.ok ? active.data : []), ...(archived.ok ? archived.data : [])];
  const current = all.find((k) => k.id === classId);
  if (!current) notFound();

  const isArchived = current.archivedAt !== null;
  const [students, invites, requests, members] = await Promise.all([
    getClassStudents(orgId, classId),
    getClassInvites(orgId, classId),
    getClassRequests(orgId, classId),
    canAssignHomeroom(membership) ? getOrgMembers(orgId) : null,
  ]);
  if (!students.ok && students.status === 403) return <StatePanel variant="forbidden" title={t.states.forbiddenTitle}>{c.errors.forbidden}</StatePanel>;
  const moveTargets = manage && !isArchived && active.ok ? active.data.filter((k) => k.id !== classId).map((k) => ({ id: k.id, name: k.name })) : null;
  return (
    <div className="space-y-8" data-testid="class-page">
      <Link className="text-sm text-primary underline-offset-4 hover:underline" href={`/${locale}/teacher/school?org=${orgId}`}>
        {c.back}
      </Link>
      <div className="border border-border bg-card p-5">
        <h1 className="text-3xl font-bold tracking-tight">{current.name}</h1>
        <p className="mt-1 text-muted-foreground">
          {membership.name} · {fmt(c.gradeLabel, { grade: gradeName(c, Number(current.grade)) })} · {c.homeroom}: {current.homeroomName ?? "—"}
        </p>
        {isArchived ? <p className="mt-2 inline-block border border-warning px-2 py-0.5 text-sm text-warning">{c.archived}</p> : null}
        {members?.ok ? (
          <div className="mt-4">
            <HomeroomForm
              t={c}
              orgId={orgId}
              classId={classId}
              current={current.homeroomUserId}
              staff={members.data.map((m) => ({ userId: m.userId, name: `${m.lastName} ${m.firstName}`.trim() }))}
            />
          </div>
        ) : null}
      </div>

      <section className="space-y-3" aria-labelledby="students-title">
        <h2 id="students-title" className="text-lg font-semibold">
          {fmt(c.studentsTitle, { count: String(students.ok ? students.data.length : 0) })}
        </h2>
        {students.ok ? <StudentList t={c} orgId={orgId} classId={classId} students={students.data} moveTargets={moveTargets} /> : <StatePanel variant="error" title={t.auth.errors.unavailable} />}
      </section>

      {!isArchived ? (
        <>
          <section className="space-y-3" aria-labelledby="requests-title">
            <h2 id="requests-title" className="text-lg font-semibold">
              {c.requestsTitle}
            </h2>
            {requests.ok ? <RequestList t={c} orgId={orgId} classId={classId} requests={requests.data} /> : <StatePanel variant="error" title={t.auth.errors.unavailable} />}
          </section>
          <ClassInviteForm t={c} orgId={orgId} classId={classId} locale={locale} />
          {invites.ok && invites.data.length > 0 ? (
            <section className="space-y-3" aria-labelledby="class-invites-title">
              <h2 id="class-invites-title" className="text-lg font-semibold">
                {c.activeInvites}
              </h2>
              <ClassInviteList t={c} orgId={orgId} classId={classId} locale={locale} invites={invites.data} />
            </section>
          ) : null}
        </>
      ) : null}

      {manage ? <ClassSettings t={c} orgId={orgId} classId={classId} initialName={current.name} initialGrade={Number(current.grade)} archived={isArchived} /> : null}
    </div>
  );
}
