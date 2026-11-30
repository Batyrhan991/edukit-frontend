import type { Dictionary } from "@/i18n/dictionaries";
import type { Schemas } from "./api/browser";
import { fmt } from "./format";
import { bullets, cell, heading, paragraph, text, type DocNode } from "./ksp-doc";
import { paragraphsOf } from "./lecture";
import type { QuizLabels } from "./quiz";

export type MethodicalDocument = Schemas["MethodicalDocument"];
export type MethodicalLabels = Dictionary["methodical"];
/** Подписи документа: свои (этапы, ресурсы) и общие подписи шапки (из тестов). */
export type MethodicalDocLabels = { met: MethodicalLabels; quiz: QuizLabels };

export const METHODICAL_KINDS = ["recommendations", "development"] as const;

export type MethodicalForm = {
  subject: string;
  grade: string;
  topic: string;
  kind: (typeof METHODICAL_KINDS)[number];
  notes: string;
  language: "kk" | "ru" | "en";
};

/** Проверка до отправки — те же правила, что на сервере (ADR-0054); окончательно решает сервер. */
export function validateMethodicalForm(form: MethodicalForm): Record<string, string> {
  const errors: Record<string, string> = {};
  if (!form.subject.trim()) errors.subject = "required";
  if (!form.grade.trim()) errors.grade = "required";
  if (!form.topic.trim()) errors.topic = "required";
  if (!METHODICAL_KINDS.includes(form.kind)) errors.kind = "unsupported";
  return errors;
}

export function totalMinutes(m: MethodicalDocument): number {
  return m.stages.reduce((sum, s) => sum + Number(s.minutes), 0);
}

/** Один документ: шапка, аннотация, цели, программа, разделы, этапы (таблица), ресурсы, результаты, источники. */
export function methodicalDoc(m: MethodicalDocument, l: MethodicalDocLabels): DocNode {
  const content: DocNode[] = [
    heading(1, m.title),
    paragraph(text(`${l.quiz.subjectLine}: `, true), text(m.subject)),
    paragraph(text(`${l.quiz.gradeLine}: `, true), text(m.grade)),
    paragraph(text(`${l.quiz.topicLine}: `, true), text(m.topic)),
    heading(2, l.met.annotation),
    ...paragraphsOf(m.annotation).map((p) => paragraph(text(p))),
    heading(2, l.met.goals),
    bullets(m.goals),
  ];
  if (m.learningObjectives.length > 0) content.push(heading(2, l.quiz.learningObjectives), bullets(m.learningObjectives.map((o) => `${o.code} ${o.text}`)));
  for (const s of m.sections) {
    content.push(heading(2, s.heading), ...paragraphsOf(s.text).map((p) => paragraph(text(p))));
    if (s.points.length > 0) content.push(bullets(s.points));
  }
  if (m.stages.length > 0) {
    content.push(heading(2, l.met.stages), {
      type: "table",
      content: [
        { type: "tableRow", content: [l.met.colStage, l.met.colMinutes, l.met.colTeacher, l.met.colStudents].map((h) => cell("tableHeader", h)) },
        ...m.stages.map((s) => ({ type: "tableRow", content: [s.name, String(s.minutes), s.teacherActivity, s.studentActivity].map((v) => cell("tableCell", v)) })),
      ],
    });
    content.push(paragraph(text(fmt(l.met.totalMinutes, { n: String(totalMinutes(m)) }))));
  }
  if (m.resources.length > 0) content.push(heading(2, l.met.resources), bullets(m.resources));
  content.push(heading(2, l.met.expectedResults), bullets(m.expectedResults));
  if (m.sources.length > 0) content.push(heading(2, l.quiz.sources), bullets(m.sources.map((s) => s.title)));
  return { type: "doc", content };
}
