import { Download } from "lucide-react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { AiCheck } from "@/components/assignments/ai-check";
import { GradeCard } from "@/components/assignments/grade-card";
import { QuizReview } from "@/components/assignments/quiz-answers";
import { AssignmentForm, DeleteAssignment, GradeForm, PublishAuto, ReturnForm } from "@/components/org/assignment-forms";
import { LoadingPanel, StatePanel } from "@/components/state-panel";
import { getDictionary } from "@/i18n/dictionaries";
import { getGeneration, getMe, getMyOrganizations, getOrgAssignment, getSubmission, getSubmissions } from "@/lib/api/server";
import { isManual, toAnswers, toQuestion } from "@/lib/assignment-quiz";
import { aiSuggestion, fileSize } from "@/lib/assignments";
import { fmt, formatDateTime } from "@/lib/format";

type Props = PageProps<"/[locale]/teacher/school/[orgId]/assignments/[assignmentId]">;

/** Задание (ADR-0089): кто сдал, работа ученика и файлы, возврат на доработку; автор меняет и удаляет задание. */
export default async function AssignmentPage({ params, searchParams }: Props) {
  const { t } = await getDictionary();
  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-10 sm:px-6">
      <Suspense fallback={<LoadingPanel label={t.states.loading} />}>
        <Assignment params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

const statusClass: Record<string, string> = {
  submitted: "border-success text-success",
  returned: "border-warning text-warning",
  reviewed: "border-primary text-primary",
};

async function Assignment({ params, searchParams }: { params: Props["params"]; searchParams: Props["searchParams"] }) {
  const { locale, t } = await getDictionary();
  const a = t.assignments;
  const { orgId, assignmentId } = await params;
  const query = await searchParams;
  const self = `/${locale}/teacher/school/${orgId}/assignments/${assignmentId}`;
  const [mine, me] = await Promise.all([getMyOrganizations(), getMe()]);
  if (!mine.ok || !me.ok) {
    if ((!mine.ok && mine.reason === "unauthorized") || (!me.ok && me.reason === "unauthorized")) redirect(`/${locale}/login?next=${self}`);
    return <StatePanel variant="error" title={t.auth.errors.unavailable} />;
  }
  if (!mine.data.memberships.some((m) => m.organizationId === orgId)) notFound();

  const [assignment, rows] = await Promise.all([getOrgAssignment(orgId, assignmentId), getSubmissions(orgId, assignmentId)]);
  if (!assignment.ok || !rows.ok) {
    if (assignment.ok === false && assignment.status === 404) notFound();
    return <StatePanel variant="error" title={t.auth.errors.unavailable} />;
  }
  const x = assignment.data;
  const owner = x.teacherId === me.data.id;
  const studentId = typeof query.student === "string" && rows.data.some((r) => r.studentId === query.student) ? query.student : null;
  const work = studentId ? await getSubmission(orgId, assignmentId, studentId) : null;
  const maxScore = Number(x.maxScore);
  const criteria = x.criteria.map((c) => ({ name: c.name, maxPoints: Number(c.maxPoints) }));
  const questions = x.questions.map(toQuestion);
  // Тест оценивается по вопросам, остальные работы — по критериям.
  const parts = questions.length > 0 ? questions.map((q, i) => ({ name: `${i + 1}. ${q.text}`, maxPoints: q.points })) : criteria;
  const allAuto = questions.length > 0 && !questions.some((q) => isManual(q.type));
  const waiting = rows.data.filter((r) => r.status === "submitted").length;
  const submission = work?.ok ? work.data : null;
  const last = submission?.grades[0];
  // Оценка за эту же сдачу — её исправляют; за прошлую — ставят новую.
  const current = submission?.status === "reviewed" && last ? { points: last.criteria.map((c) => Number(c.points)), score: Number(last.score), comment: last.comment } : null;
  const gradable = owner && (submission?.status === "submitted" || submission?.status === "reviewed");
  const check = gradable && submission?.aiCheck ? await getGeneration(submission.aiCheck) : null;
  const generation = check?.ok ? check.data : null;
  const ai = aiSuggestion(generation?.assessmentCheck);
  const kinds = a.kinds as Record<string, string>;
  const statuses = a.statuses as Record<string, string>;
  const th = "border-b border-border px-3 py-2 text-left font-medium";
  const td = "border-b border-border px-3 py-2";

  return (
    <div className="space-y-8" data-testid="assignment-page">
      <Link className="text-sm text-primary underline-offset-4 hover:underline" href={`/${locale}/teacher/school/${orgId}/assignments`}>
        {a.backToList}
      </Link>
      <div className="space-y-2 border border-border bg-card p-5">
        <p className="text-sm text-muted-foreground">
          {x.className} · {x.subjectName} · {kinds[x.kind] ?? x.kind}
        </p>
        <h1 className="text-3xl font-bold tracking-tight">{x.title}</h1>
        <p className="text-sm text-muted-foreground">
          {x.dueAt ? fmt(a.student.due, { date: formatDateTime(x.dueAt, locale) }) : a.noDue}
          {x.dueAt && x.allowLate ? ` · ${a.allowLate}` : ""} · {fmt(a.recipients, { n: String(x.recipients) })}
        </p>
        {x.instructions ? <p className="whitespace-pre-wrap pt-2">{x.instructions}</p> : null}
      </div>

      <section className="space-y-3" aria-labelledby="rows-title">
        <h2 id="rows-title" className="text-xl font-semibold">
          {a.columns.submitted}: {fmt(a.submittedOf, { n: String(x.submitted), total: String(x.recipients) })}
        </h2>
        <div className="relative overflow-x-auto border border-border bg-card">
          <table className="w-full min-w-[640px] text-sm" data-testid="submissions-table">
            <thead>
              <tr>
                <th className={th}>{a.columns.student}</th>
                <th className={th}>{a.columns.status}</th>
                <th className={th}>{a.columns.submittedAt}</th>
                <th className={`${th} text-right`}>{a.columns.attempts}</th>
                <th className={`${th} text-right`}>{a.columns.files}</th>
                <th className={`${th} text-right`}>{a.columns.score}</th>
                <th className={th}>
                  <span className="sr-only">{a.openWork}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.data.map((r) => (
                <tr key={r.studentId} aria-current={r.studentId === studentId ? "true" : undefined} className={r.studentId === studentId ? "bg-muted" : undefined}>
                  <td className={td}>{r.studentName}</td>
                  <td className={td}>
                    <span className={`border px-2 py-0.5 text-xs ${statusClass[r.status] ?? "border-border text-muted-foreground"}`}>{statuses[r.status] ?? r.status}</span>
                  </td>
                  <td className={td}>
                    {r.submittedAt ? formatDateTime(r.submittedAt, locale) : "—"}
                    {r.late ? <span className="ml-1 text-xs text-warning">({a.late})</span> : null}
                  </td>
                  <td className={`${td} text-right tabular-nums`}>{r.attempts}</td>
                  <td className={`${td} text-right tabular-nums`}>{r.files}</td>
                  <td className={`${td} text-right tabular-nums`}>
                    {r.score === null ? "—" : fmt(a.grade.of, { n: String(r.score), max: String(maxScore) })}
                    {r.auto !== null && r.status === "submitted" ? <span className="block text-xs text-muted-foreground">{fmt(a.test.auto, { n: String(r.auto), max: String(maxScore) })}</span> : null}
                  </td>
                  <td className={td}>
                    {Number(r.attempts) > 0 ? (
                      // Обычная ссылка: полная загрузка, чтобы баллы и комментарий одного ученика не остались в форме другого.
                      <a className="text-primary underline-offset-4 hover:underline" href={`${self}?student=${r.studentId}#work`}>
                        {a.openWork}
                      </a>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {owner && allAuto ? <PublishAuto t={a} orgId={orgId} assignmentId={assignmentId} count={waiting} /> : null}
      </section>

      {work ? (
        <section id="work" className="space-y-4 border border-border bg-card p-5" aria-labelledby="work-title" data-testid="submission-view">
          {!work.ok ? (
            <StatePanel variant="error" title={t.auth.errors.unavailable} />
          ) : (
            <>
              <h2 id="work-title" className="text-xl font-semibold">
                {fmt(a.work, { name: work.data.studentName })}
              </h2>
              {Number(work.data.attempts) === 0 ? (
                <p className="text-muted-foreground">{a.notSubmittedYet}</p>
              ) : (
                <>
                  <div className="space-y-1">
                    <h3 className="text-sm font-medium text-muted-foreground">{a.answer}</h3>
                    {questions.length > 0 ? (
                      <QuizReview t={a.test} labels={t.quiz} questions={questions} answers={toAnswers(work.data.answers, questions.length)} auto={work.data.auto.map((p) => (p === null ? null : Number(p)))} />
                    ) : (
                      <p className="whitespace-pre-wrap">{work.data.text || a.noText}</p>
                    )}
                  </div>
                  {work.data.files.length > 0 ? (
                    <div className="space-y-1">
                      <h3 className="text-sm font-medium text-muted-foreground">{a.filesTitle}</h3>
                      <ul className="space-y-1">
                        {work.data.files.map((f) => (
                          <li key={f.id}>
                            <a className="inline-flex min-h-10 items-center gap-2 text-primary underline-offset-4 hover:underline" href={`/api/v1/organizations/${orgId}/assignments/${assignmentId}/files/${f.id}`} download={f.fileName}>
                              <Download className="size-4" aria-hidden />
                              {f.fileName} <span className="text-xs text-muted-foreground">({fileSize(Number(f.sizeBytes), locale)})</span>
                            </a>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                  {work.data.teacherComment ? (
                    <div className="border-l-2 border-warning pl-3">
                      <h3 className="text-sm font-medium text-muted-foreground">{a.teacherComment}</h3>
                      <p className="whitespace-pre-wrap">{work.data.teacherComment}</p>
                    </div>
                  ) : null}
                  {work.data.grades.length > 0 ? (
                    <div className="space-y-3 border-t border-border pt-4">
                      <h3 className="font-semibold">{a.grade.title}</h3>
                      <GradeCard t={a.grade} locale={locale} grade={work.data.grades[0]} />
                      {work.data.grades.length > 1 ? (
                        <details data-testid="grade-history">
                          <summary className="min-h-10 cursor-pointer text-sm text-primary">{a.grade.history}</summary>
                          <ol className="space-y-4 border-l-2 border-border pl-4">
                            {work.data.grades.slice(1).map((g) => (
                              <li key={g.publishedAt}>
                                <GradeCard t={a.grade} locale={locale} grade={g} />
                              </li>
                            ))}
                          </ol>
                        </details>
                      ) : null}
                    </div>
                  ) : null}
                  {gradable && questions.length === 0 ? (
                    <AiCheck
                      t={a}
                      errors={t.quiz.errors}
                      locale={locale}
                      orgId={orgId}
                      assignmentId={assignmentId}
                      studentId={work.data.studentId}
                      version={Number(work.data.version)}
                      hasPhoto={work.data.files.some((f) => f.kind === "jpg" || f.kind === "png")}
                      initial={generation}
                    />
                  ) : null}
                  {gradable ? (
                    <div className="space-y-2 border-t border-border pt-4">
                      <h3 className="font-semibold">{current ? a.grade.correct : a.grade.publish}</h3>
                      <GradeForm
                        // Новый черновик AI — форма заново, с его баллами.
                        key={ai && !current ? generation?.id : "manual"}
                        t={a}
                        orgId={orgId}
                        assignmentId={assignmentId}
                        studentId={work.data.studentId}
                        version={Number(work.data.version)}
                        maxScore={maxScore}
                        criteria={parts}
                        suggested={ai?.points ?? work.data.auto.map((p) => (p === null ? null : Number(p)))}
                        suggestedComment={ai?.comment}
                        current={current}
                      />
                    </div>
                  ) : null}
                  {gradable ? (
                    <div className="space-y-2 border-t border-border pt-4">
                      <h3 className="font-semibold">{a.returnTitle}</h3>
                      <ReturnForm t={a} orgId={orgId} assignmentId={assignmentId} studentId={work.data.studentId} />
                    </div>
                  ) : null}
                </>
              )}
            </>
          )}
        </section>
      ) : null}

      {owner ? (
        <section className="space-y-4 border border-border bg-card p-5" aria-labelledby="edit-title">
          <h2 id="edit-title" className="text-xl font-semibold">
            {a.edit}
          </h2>
          <AssignmentForm
            t={a}
            quizLabels={t.quiz}
            locale={locale}
            orgId={orgId}
            assignmentId={assignmentId}
            initial={{ title: x.title, instructions: x.instructions, kind: x.kind, dueAt: x.dueAt ?? null, allowLate: x.allowLate, maxAttempts: Number(x.maxAttempts), studentIds: x.studentIds ?? null, maxScore, criteria, graded: Number(x.graded) > 0, questions, started: rows.data.some((r) => r.status !== "new") }}
          />
          {Number(x.submitted) === 0 ? <DeleteAssignment t={a} orgId={orgId} assignmentId={assignmentId} listHref={`/${locale}/teacher/school/${orgId}/assignments`} /> : null}
        </section>
      ) : null}
    </div>
  );
}
