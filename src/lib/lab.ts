import type { Dictionary } from "@/i18n/dictionaries";
import type { Schemas } from "./api/browser";
import { fmt } from "./format";
import { bullets, cell, heading, paragraph, text, type DocNode } from "./ksp-doc";
import { paragraphsOf } from "./lecture";
import type { QuizLabels } from "./quiz";

export type LabDocument = Schemas["LabDocument"];
export type LabLabels = Dictionary["lab"];
/** Подписи документа: свои (ход работы, таблица) и общие подписи шапки и баллов (из тестов). */
export type LabDocLabels = { lab: LabLabels; quiz: QuizLabels };

export const LAB_KINDS = ["lab", "practical"] as const;

export type LabForm = {
  subject: string;
  grade: string;
  topic: string;
  kind: (typeof LAB_KINDS)[number];
  notes: string;
  language: "kk" | "ru" | "en";
};

/** Проверка до отправки — те же правила, что на сервере (ADR-0053); окончательно решает сервер. */
export function validateLabForm(form: LabForm): Record<string, string> {
  const errors: Record<string, string> = {};
  if (!form.subject.trim()) errors.subject = "required";
  if (!form.grade.trim()) errors.grade = "required";
  if (!form.topic.trim()) errors.topic = "required";
  if (!LAB_KINDS.includes(form.kind)) errors.kind = "unsupported";
  return errors;
}

/** Заголовок хода работы: у практической — «Задания». */
export function stepsTitle(lab: LabDocument, l: LabLabels): string {
  return lab.kind === "practical" ? l.tasks : l.steps;
}

export function totalPoints(lab: LabDocument): number {
  return lab.criteria.reduce((sum, c) => sum + Number(c.points), 0);
}

const ordered = (items: readonly string[]): DocNode => ({
  type: "orderedList",
  attrs: { start: 1, type: null },
  content: items.filter((i) => i.trim()).map((i) => ({ type: "listItem", content: [paragraph(text(i))] })),
});

const table = (header: readonly string[], rows: readonly (readonly string[])[]): DocNode => ({
  type: "table",
  content: [
    { type: "tableRow", content: header.map((h) => cell("tableHeader", h)) },
    ...rows.map((r) => ({ type: "tableRow", content: r.map((v) => cell("tableCell", v)) })),
  ],
});

function header(lab: LabDocument, l: QuizLabels): DocNode[] {
  return [
    paragraph(text(`${l.subjectLine}: `, true), text(lab.subject)),
    paragraph(text(`${l.gradeLine}: `, true), text(lab.grade)),
    paragraph(text(`${l.topicLine}: `, true), text(lab.topic)),
  ];
}

function criteriaNodes(lab: LabDocument, l: LabDocLabels): DocNode[] {
  return [
    heading(2, l.lab.criteria),
    bullets(lab.criteria.map((c) => `${c.text} — ${fmt(l.quiz.points, { n: String(c.points) })}`)),
    paragraph(text(fmt(l.quiz.totalLine, { n: String(totalPoints(lab)) }))),
  ];
}

/** Бланк для учеников: всё, кроме ожидаемых результатов, ответов и вывода; таблица — пустые строки. */
export function labStudentDoc(lab: LabDocument, l: LabDocLabels): DocNode {
  const content: DocNode[] = [heading(1, lab.title), ...header(lab, l.quiz), paragraph(text(l.quiz.studentLine))];
  content.push(heading(2, l.lab.goal), paragraph(text(lab.goal)));
  if (lab.equipment.length > 0) content.push(heading(2, l.lab.equipment), bullets(lab.equipment));
  if (lab.safety.length > 0) content.push(heading(2, l.lab.safety), bullets(lab.safety));
  const theory = paragraphsOf(lab.theory);
  if (theory.length > 0) content.push(heading(2, l.lab.theory), ...theory.map((p) => paragraph(text(p))));
  content.push(heading(2, stepsTitle(lab, l.lab)), ordered(lab.steps.map((s) => s.text)));
  if (lab.resultTable.columns.length > 0) {
    const empty = lab.resultTable.columns.map(() => "");
    content.push(heading(2, l.lab.table), table(["№", ...lab.resultTable.columns], Array.from({ length: Number(lab.resultTable.rows) }, (_, i) => [String(i + 1), ...empty])));
  }
  content.push(heading(2, l.lab.questions));
  lab.questions.forEach((q, i) => content.push(paragraph(text(`${i + 1}. ${q.text}`)), paragraph(text(l.quiz.answerLine))));
  content.push(heading(2, l.lab.conclusion), paragraph(text(l.lab.conclusionLine)));
  content.push(...criteriaNodes(lab, l));
  return { type: "doc", content };
}

/** Ключ учителя: ожидаемые результаты шагов, ответы, ожидаемый вывод, критерии, цели и источники. */
export function labKeyDoc(lab: LabDocument, l: LabDocLabels): DocNode {
  const content: DocNode[] = [heading(1, fmt(l.lab.keyDoc, { title: lab.title })), ...header(lab, l.quiz)];
  if (lab.learningObjectives.length > 0) content.push(heading(2, l.quiz.learningObjectives), bullets(lab.learningObjectives.map((o) => `${o.code} ${o.text}`)));
  content.push(heading(2, stepsTitle(lab, l.lab)), table([l.quiz.colNumber, l.lab.colStep, l.lab.expected], lab.steps.map((s) => [String(s.number), s.text, s.expected])));
  content.push(heading(2, l.lab.questions), table([l.quiz.colNumber, l.lab.questions, l.quiz.answer], lab.questions.map((q, i) => [String(i + 1), q.text, q.answer])));
  content.push(heading(2, l.lab.expectedConclusion), paragraph(text(lab.conclusion)));
  content.push(...criteriaNodes(lab, l));
  if (lab.sources.length > 0) content.push(heading(2, l.quiz.sources), bullets(lab.sources.map((s) => s.title)));
  return { type: "doc", content };
}
