import type { Dictionary } from "@/i18n/dictionaries";
import type { SubmissionView } from "@/lib/api/server";
import { fmt, formatDateTime } from "@/lib/format";

/** Опубликованная оценка: итог, баллы по критериям и комментарий. Причина исправления приходит только сотрудникам. */
export function GradeCard({ t, locale, grade }: { t: Dictionary["assignments"]["grade"]; locale: string; grade: SubmissionView["grades"][number] }) {
  return (
    <div className="space-y-2" data-testid="grade-card">
      <p className="text-2xl font-bold tabular-nums">{fmt(t.of, { n: String(grade.score), max: String(grade.maxScore) })}</p>
      {grade.criteria.length > 0 ? (
        <ul className="divide-y divide-border border border-border text-sm">
          {grade.criteria.map((c, i) => (
            <li key={i} className="flex justify-between gap-4 px-3 py-2">
              <span className="min-w-0 break-words">{c.name}</span>
              <span className="shrink-0 tabular-nums">{fmt(t.of, { n: String(c.points), max: String(c.maxPoints) })}</span>
            </li>
          ))}
        </ul>
      ) : null}
      {grade.comment ? <p className="whitespace-pre-wrap">{grade.comment}</p> : null}
      {grade.reason ? <p className="text-sm text-muted-foreground">{fmt(t.reasonLine, { reason: grade.reason })}</p> : null}
      <p className="text-xs text-muted-foreground">{fmt(t.meta, { date: formatDateTime(grade.publishedAt, locale), teacher: grade.teacherName })}</p>
    </div>
  );
}
