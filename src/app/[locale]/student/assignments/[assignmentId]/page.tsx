import { Download } from "lucide-react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { GradeCard } from "@/components/assignments/grade-card";
import { QuizAnswers } from "@/components/assignments/quiz-answers";
import { LoadingPanel, StatePanel } from "@/components/state-panel";
import { SubmissionEditor } from "@/components/student/submission-editor";
import { getDictionary } from "@/i18n/dictionaries";
import { getMe, getMyAssignment } from "@/lib/api/server";
import { toAnswers } from "@/lib/assignment-quiz";
import { fileSize } from "@/lib/assignments";
import { fmt, formatDateTime } from "@/lib/format";

type Props = PageProps<"/[locale]/student/assignments/[assignmentId]">;

/** Задание в кабинете ученика (ADR-0089): условие, свой ответ и файлы, сдача; после сдачи — только просмотр. */
export default async function StudentAssignmentPage({ params }: Props) {
  const { t } = await getDictionary();
  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6">
      <Suspense fallback={<LoadingPanel label={t.states.loading} />}>
        <StudentAssignment params={params} />
      </Suspense>
    </div>
  );
}

async function StudentAssignment({ params }: { params: Props["params"] }) {
  const { locale, t } = await getDictionary();
  const a = t.assignments;
  const s = a.student;
  const { assignmentId } = await params;
  const me = await getMe();
  if (!me.ok) {
    if (me.reason === "unauthorized") redirect(`/${locale}/login?next=/${locale}/student/assignments/${assignmentId}`);
    return <StatePanel variant="error" title={t.auth.errors.unavailable} />;
  }
  if (me.data.baseRole !== "Student") redirect(`/${locale}/teacher`);
  const result = await getMyAssignment(assignmentId);
  if (!result.ok) {
    if (result.status === 404) notFound();
    return <StatePanel variant="error" title={t.auth.errors.unavailable} />;
  }
  const { assignment: x, instructions, criteria, questions, questionsKey, submission } = result.data;
  const answers = toAnswers(submission.answers, questions.length);
  const kinds = a.kinds as Record<string, string>;
  const statuses = a.statuses as Record<string, string>;
  const editable = submission.status === "new" || submission.status === "in_progress" || submission.status === "returned";

  return (
    <div className="space-y-6" data-testid="student-assignment">
      <Link className="text-sm text-primary underline-offset-4 hover:underline" href={`/${locale}/student`}>
        ← {s.title}
      </Link>
      <div className="space-y-2 border border-border bg-card p-5">
        <p className="text-sm text-muted-foreground">
          {x.subjectName} · {kinds[x.kind] ?? x.kind} · {fmt(s.teacher, { name: x.teacherName })}
        </p>
        <h1 className="text-3xl font-bold tracking-tight">{x.title}</h1>
        <p className={`text-sm ${x.overdue ? "text-destructive" : "text-muted-foreground"}`}>
          {x.dueAt ? fmt(s.due, { date: formatDateTime(x.dueAt, locale) }) : s.noDue}
          {x.overdue ? ` · ${a.overdue}` : ""}
          {x.dueAt && x.allowLate ? ` · ${s.lateAllowed}` : ""} · {fmt(s.attemptsLeft, { used: String(x.attempts), max: String(x.maxAttempts) })}
        </p>
        <p className="text-sm">
          <span className="border border-border px-2 py-0.5 text-xs">{statuses[submission.status] ?? submission.status}</span>
        </p>
        {instructions ? <p className="whitespace-pre-wrap pt-2">{instructions}</p> : null}
        <p className="pt-2 text-sm text-muted-foreground">
          {a.maxScore}: {x.maxScore}
        </p>
        {criteria.length > 0 ? (
          <div className="space-y-1 text-sm" data-testid="criteria">
            <h2 className="font-medium">{a.criteria}</h2>
            <ul className="divide-y divide-border border border-border">
              {criteria.map((c, i) => (
                <li key={i} className="flex justify-between gap-4 px-3 py-2">
                  <span className="min-w-0 break-words">{c.name}</span>
                  <span className="shrink-0 tabular-nums">{c.maxPoints}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>

      {submission.grades.length > 0 ? (
        <section className="space-y-2 border border-primary bg-card p-5" aria-labelledby="grade-title" data-testid="my-grade">
          <h2 id="grade-title" className="font-semibold">
            {a.grade.title}
          </h2>
          <GradeCard t={a.grade} locale={locale} grade={submission.grades[0]} />
          {submission.status === "reviewed" ? null : <p className="text-sm text-muted-foreground">{a.grade.previous}</p>}
        </section>
      ) : null}

      {submission.teacherComment && submission.status === "returned" ? (
        <div className="border-l-2 border-warning bg-card p-4" data-testid="teacher-comment">
          <h2 className="text-sm font-medium text-muted-foreground">{a.teacherComment}</h2>
          <p className="whitespace-pre-wrap">{submission.teacherComment}</p>
        </div>
      ) : null}

      <section className="border border-border bg-card p-5">
        {editable ? (
          <SubmissionEditor
            t={a}
            locale={locale}
            assignmentId={assignmentId}
            initialText={submission.text}
            initialVersion={Number(submission.version)}
            files={submission.files.map((f) => ({ id: f.id, fileName: f.fileName, sizeBytes: f.sizeBytes }))}
            quiz={questions.length > 0 ? { labels: t.quiz, questions, questionsKey, answers } : null}
          />
        ) : (
          <div className="space-y-4" data-testid="submission-locked">
            {submission.status === "submitted" ? (
              <StatePanel variant="success" title={s.submitted}>
                {s.lockedNote}
              </StatePanel>
            ) : null}
            {questions.length > 0 ? (
              <QuizAnswers t={a.test} labels={t.quiz} questions={questions} answers={answers} disabled />
            ) : (
              <div className="space-y-1">
                <h2 className="font-medium">{s.yourAnswer}</h2>
                <p className="whitespace-pre-wrap">{submission.text || a.noText}</p>
              </div>
            )}
            {submission.files.length > 0 ? (
              <ul className="space-y-1">
                {submission.files.map((f) => (
                  <li key={f.id}>
                    <a className="inline-flex min-h-10 items-center gap-2 text-primary underline-offset-4 hover:underline" href={`/api/v1/student/assignments/${assignmentId}/files/${f.id}`} download={f.fileName}>
                      <Download className="size-4" aria-hidden />
                      {f.fileName} <span className="text-xs text-muted-foreground">({fileSize(Number(f.sizeBytes), locale)})</span>
                    </a>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        )}
      </section>
    </div>
  );
}
