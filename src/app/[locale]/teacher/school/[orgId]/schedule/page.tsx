import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { AutoPanel, BellsForm, CatalogForm, LoadForm, LoadRow, PeriodsForm, ShiftForm, UnavailabilityForm, WeekGrid } from "@/components/org/schedule-forms";
import { LoadingPanel, StatePanel } from "@/components/state-panel";
import { getDictionary } from "@/i18n/dictionaries";
import { getAssignments, getLessons, getMyOrganizations, getOrgClasses, getOrgMembers, getScheduleSettings, getUnavailability } from "@/lib/api/server";
import { fmt } from "@/lib/format";
import { canManageClasses } from "@/lib/organizations";
import { hhmm, schoolYear } from "@/lib/schedule";

type Props = PageProps<"/[locale]/teacher/school/[orgId]/schedule">;

/** Расписание школы (ADR-0086): настройки, нагрузка и сетка недели. Права и накладки проверяет сервер. */
export default async function SchedulePage({ params, searchParams }: Props) {
  const { t } = await getDictionary();
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6">
      <Suspense fallback={<LoadingPanel label={t.states.loading} />}>
        <Schedule params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Schedule({ params, searchParams }: { params: Props["params"]; searchParams: Props["searchParams"] }) {
  const { locale, t } = await getDictionary();
  const s = t.schedule;
  const { orgId } = await params;
  const query = await searchParams;
  const mine = await getMyOrganizations();
  if (!mine.ok) {
    if (mine.reason === "unauthorized") redirect(`/${locale}/login?next=/${locale}/teacher/school/${orgId}/schedule`);
    return <StatePanel variant="error" title={t.auth.errors.unavailable} />;
  }
  const membership = mine.data.memberships.find((m) => m.organizationId === orgId);
  if (!membership) notFound();
  const canEdit = canManageClasses(membership);

  const [settings, classes, assignments, members, blocks] = await Promise.all([
    getScheduleSettings(orgId),
    getOrgClasses(orgId),
    getAssignments(orgId),
    canEdit ? getOrgMembers(orgId) : null,
    canEdit ? getUnavailability(orgId) : null,
  ]);
  const staff = members?.ok ? members.data.map((m) => ({ id: m.userId, name: `${m.lastName} ${m.firstName}`.trim() })).sort((a, b) => a.name.localeCompare(b.name)) : [];
  if (!settings.ok || !classes.ok || !assignments.ok) return <StatePanel variant="error" title={t.auth.errors.unavailable} />;
  const { periods, bells, rooms, subjects } = settings.data;

  const teacherOptions = [...new Map(assignments.data.map((a) => [a.teacherId, { id: a.teacherId, name: a.teacherName }])).values()].sort((a, b) => a.name.localeCompare(b.name));
  const teacherId = typeof query.teacher === "string" && teacherOptions.some((o) => o.id === query.teacher) ? query.teacher : null;
  const current = teacherId ? null : (classes.data.find((k) => k.id === query.class) ?? classes.data[0] ?? null);
  const lessons = teacherId ? await getLessons(orgId, { teacherId }) : current ? await getLessons(orgId, { classId: current.id }) : null;

  const twoShifts = new Set(bells.map((b) => Number(b.shift))).size > 1;
  const slots = bells
    .filter((b) => (current ? Number(b.shift) === Number(current.shift) : true))
    .map((b) => {
      const lesson = fmt(s.lessonN, { n: String(b.number) });
      return {
        key: `${b.shift}-${b.number}`,
        number: Number(b.number),
        shift: Number(b.shift),
        label: !current && twoShifts ? `${fmt(s.shiftN, { n: String(b.shift) })}, ${lesson}` : lesson,
        time: `${hhmm(b.startsAt)}–${hhmm(b.endsAt)}`,
      };
    });
  const free = current
    ? assignments.data
        .filter((a) => a.classId === current.id)
        .map((a) => ({ id: a.id, subjectName: a.subjectName, teacherName: a.teacherName, subjectRoomId: subjects.find((x) => x.id === a.subjectId)?.roomId ?? null, left: Number(a.hoursPerWeek) - Number(a.placed) }))
    : [];
  const viewLink = (key: "class" | "teacher", id: string) => `/${locale}/teacher/school/${orgId}/schedule?${key}=${id}#grid-title`;
  const tab = (active: boolean) => `inline-flex min-h-10 items-center border px-3 text-sm ${active ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card hover:bg-muted"}`;

  return (
    <div className="space-y-8" data-testid="schedule-page">
      <Link className="text-sm text-primary underline-offset-4 hover:underline" href={`/${locale}/teacher/school?org=${orgId}`}>
        {s.back}
      </Link>
      <div className="border border-border bg-card p-5">
        <h1 className="text-3xl font-bold tracking-tight">{s.title}</h1>
        <p className="mt-1 text-muted-foreground">{membership.name}</p>
        <p className="mt-2 max-w-3xl text-sm text-muted-foreground">{s.intro}</p>
        {!canEdit ? <p className="mt-2 text-sm">{s.readOnly}</p> : null}
      </div>

      <section className="space-y-3" aria-labelledby="grid-title">
        <h2 id="grid-title" className="text-xl font-semibold">
          {s.gridTitle}
        </h2>
        {canEdit && classes.data.length > 0 ? <AutoPanel t={s} orgId={orgId} /> : null}
        {classes.data.length === 0 ? (
          <StatePanel variant="empty" title={s.noClasses} />
        ) : (
          <>
            <nav aria-label={s.viewClass} className="flex flex-wrap gap-1.5" data-testid="grid-classes">
              {classes.data.map((k) => (
                <Link key={k.id} href={viewLink("class", k.id)} className={tab(current?.id === k.id)} aria-current={current?.id === k.id ? "page" : undefined}>
                  {k.name}
                </Link>
              ))}
            </nav>
            {teacherOptions.length > 0 ? (
              <nav aria-label={s.viewTeacher} className="flex flex-wrap items-center gap-1.5">
                <span className="text-sm text-muted-foreground">{s.viewTeacher}:</span>
                {teacherOptions.map((o) => (
                  <Link key={o.id} href={viewLink("teacher", o.id)} className={tab(teacherId === o.id)} aria-current={teacherId === o.id ? "page" : undefined}>
                    {o.name}
                  </Link>
                ))}
              </nav>
            ) : null}
            {current && canEdit ? <ShiftForm t={s} orgId={orgId} classId={current.id} shift={Number(current.shift)} /> : null}
            {lessons && !lessons.ok ? (
              <StatePanel variant="error" title={t.auth.errors.unavailable} />
            ) : (
              <WeekGrid
                owner={current?.id ?? teacherId ?? ""}
                t={s}
                orgId={orgId}
                slots={slots}
                lessons={lessons?.data ?? []}
                free={free}
                rooms={rooms}
                canEdit={canEdit && current !== null}
                showClass={current === null}
              />
            )}
          </>
        )}
      </section>

      <section className="space-y-3" aria-labelledby="load-title">
        <div>
          <h2 id="load-title" className="text-xl font-semibold">
            {s.loadTitle}
          </h2>
          <p className="text-sm text-muted-foreground">{s.loadHint}</p>
        </div>
        {assignments.data.length === 0 ? (
          <p className="text-sm text-muted-foreground">{s.noLoad}</p>
        ) : (
          <ul className="divide-y divide-border border border-border bg-card" data-testid="load-list">
            {assignments.data.map((a) => (
              <LoadRow key={a.id} t={s} orgId={orgId} load={a} canEdit={canEdit} />
            ))}
          </ul>
        )}
        {canEdit && members?.ok ? (
          <LoadForm
            t={s}
            orgId={orgId}
            classes={classes.data.map((k) => ({ id: k.id, name: k.name }))}
            subjects={subjects}
            teachers={staff}
          />
        ) : null}
      </section>

      <section className="space-y-4" aria-labelledby="settings-title">
        <h2 id="settings-title" className="text-xl font-semibold">
          {s.settingsTitle}
        </h2>
        <div className="grid gap-4 lg:grid-cols-2">
          <PeriodsForm t={s} orgId={orgId} canEdit={canEdit} year={schoolYear(new Date())} initial={periods.map((p) => ({ name: p.name, startsOn: p.startsOn, endsOn: p.endsOn }))} />
          <BellsForm
            t={s}
            orgId={orgId}
            canEdit={canEdit}
            initial={bells.map((b) => ({ shift: Number(b.shift), number: Number(b.number), startsAt: hhmm(b.startsAt), endsAt: hhmm(b.endsAt) }))}
          />
          <CatalogForm t={s} orgId={orgId} kind="rooms" items={rooms} rooms={rooms} canEdit={canEdit} />
          <CatalogForm t={s} orgId={orgId} kind="subjects" items={subjects} rooms={rooms} canEdit={canEdit} />
          {canEdit && blocks?.ok ? <UnavailabilityForm t={s} orgId={orgId} teachers={staff} initial={blocks.data} /> : null}
        </div>
      </section>
    </div>
  );
}
