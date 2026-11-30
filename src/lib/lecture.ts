import type { Dictionary } from "@/i18n/dictionaries";
import type { Schemas } from "./api/browser";
import { bullets, heading, paragraph, text, type DocNode } from "./ksp-doc";
import type { QuizLabels } from "./quiz";

export type LectureDocument = Schemas["LectureDocument"];
export type LectureLabels = Dictionary["lecture"];
/** Подписи документа: свои (план, словарь) и общие подписи шапки (из тестов). */
export type LectureDocLabels = { lc: LectureLabels; quiz: QuizLabels };

export const LECTURE_FORMATS = ["notes", "lecture"] as const;
export const LECTURE_LENGTHS = ["short", "medium", "long"] as const;

export type LectureForm = {
  subject: string;
  grade: string;
  topic: string;
  format: (typeof LECTURE_FORMATS)[number];
  length: (typeof LECTURE_LENGTHS)[number];
  notes: string;
  language: "kk" | "ru" | "en";
};

/** Проверка до отправки — те же правила, что на сервере (ADR-0052); окончательно решает сервер. */
export function validateLectureForm(form: LectureForm): Record<string, string> {
  const errors: Record<string, string> = {};
  if (!form.subject.trim()) errors.subject = "required";
  if (!form.grade.trim()) errors.grade = "required";
  if (!form.topic.trim()) errors.topic = "required";
  if (!LECTURE_FORMATS.includes(form.format)) errors.format = "unsupported";
  if (!LECTURE_LENGTHS.includes(form.length)) errors.length = "unsupported";
  return errors;
}

/** Абзацы текста раздела: AI разделяет их пустой строкой. */
export function paragraphsOf(value: string): string[] {
  return value
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
}

const ordered = (items: readonly string[]): DocNode => ({
  type: "orderedList",
  attrs: { start: 1, type: null },
  content: items.filter((i) => i.trim()).map((i) => ({ type: "listItem", content: [paragraph(text(i))] })),
});

/** Один документ: шапка, цели, план, разделы с главными мыслями, словарь, вопросы, источники. */
export function lectureDoc(lc: LectureDocument, l: LectureDocLabels): DocNode {
  const content: DocNode[] = [
    heading(1, lc.title),
    paragraph(text(`${l.quiz.subjectLine}: `, true), text(lc.subject)),
    paragraph(text(`${l.quiz.gradeLine}: `, true), text(lc.grade)),
    paragraph(text(`${l.quiz.topicLine}: `, true), text(lc.topic)),
  ];
  if (lc.learningObjectives.length > 0) content.push(heading(2, l.quiz.learningObjectives), bullets(lc.learningObjectives.map((o) => `${o.code} ${o.text}`)));
  if (lc.plan.length > 0) content.push(heading(2, l.lc.plan), ordered(lc.plan));
  lc.sections.forEach((s, i) => {
    content.push(heading(2, `${i + 1}. ${s.heading}`), ...paragraphsOf(s.text).map((p) => paragraph(text(p))));
    if (s.keyPoints.length > 0) content.push(paragraph(text(`${l.lc.keyPoints}:`, true)), bullets(s.keyPoints));
  });
  if (lc.glossary.length > 0) {
    content.push(
      heading(2, l.lc.glossary),
      ...lc.glossary.map((g) => paragraph(text(g.term, true), text(` — ${g.definition}`))),
    );
  }
  if (lc.questions.length > 0) content.push(heading(2, l.lc.questions), ordered(lc.questions));
  if (lc.sources.length > 0) content.push(heading(2, l.quiz.sources), bullets(lc.sources.map((s) => s.title)));
  return { type: "doc", content };
}
