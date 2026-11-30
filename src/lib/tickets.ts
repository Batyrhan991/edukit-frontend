import type { Dictionary } from "@/i18n/dictionaries";
import type { Schemas } from "./api/browser";
import { fmt } from "./format";
import { bullets, cell, heading, paragraph, text, type DocNode } from "./ksp-doc";
import type { QuizLabels } from "./quiz";

export type TicketsDocument = Schemas["TicketsDocument"];
export type TicketsLabels = Dictionary["tickets"];
/** Подписи документа: свои (билет, ответ, критерии) и общие подписи шапки (из тестов). */
export type TicketsDocLabels = { tk: TicketsLabels; quiz: QuizLabels };

export type TicketsForm = {
  subject: string;
  grade: string;
  topic: string;
  ticketCount: string;
  questionsPerTicket: string;
  practical: boolean;
  notes: string;
  language: "kk" | "ru" | "en";
};

/** Проверка до отправки — те же правила, что на сервере (ADR-0055); окончательно решает сервер. */
export function validateTicketsForm(form: TicketsForm): Record<string, string> {
  const errors: Record<string, string> = {};
  if (!form.subject.trim()) errors.subject = "required";
  if (!form.grade.trim()) errors.grade = "required";
  if (!form.topic.trim()) errors.topic = "required";
  const tickets = Number(form.ticketCount);
  if (!Number.isInteger(tickets) || tickets < 5 || tickets > 30) errors.ticketCount = "out_of_range";
  const questions = Number(form.questionsPerTicket);
  if (!Number.isInteger(questions) || questions < 2 || questions > 4) errors.questionsPerTicket = "out_of_range";
  return errors;
}

/** Текст вопроса в билете: у практического — пометка «Практическое задание». */
export function questionLine(q: TicketsDocument["tickets"][number]["questions"][number], l: TicketsLabels): string {
  return q.type === "practice" ? `${q.number}. ${l.practiceLabel}. ${q.text}` : `${q.number}. ${q.text}`;
}

/** Билеты для печати: каждый билет — с заголовка «Билет № N», без ответов. */
export function ticketsStudentDoc(doc: TicketsDocument, l: TicketsDocLabels): DocNode {
  const content: DocNode[] = [
    heading(1, doc.title),
    paragraph(text(`${l.quiz.subjectLine}: `, true), text(doc.subject)),
    paragraph(text(`${l.quiz.gradeLine}: `, true), text(doc.grade)),
  ];
  if (doc.instructions.trim()) content.push(paragraph(text(doc.instructions, true)));
  for (const t of doc.tickets) {
    content.push(heading(2, fmt(l.tk.ticketTitle, { n: String(t.number) })), ...t.questions.map((q) => paragraph(text(questionLine(q, l.tk)))));
  }
  return { type: "doc", content };
}

/** Ключ учителя: по каждому билету таблица «№ — вопрос — ответ — критерии», цели и источники. */
export function ticketsKeyDoc(doc: TicketsDocument, l: TicketsDocLabels): DocNode {
  const content: DocNode[] = [
    heading(1, fmt(l.tk.keyDoc, { title: doc.title })),
    paragraph(text(`${l.quiz.subjectLine}: `, true), text(doc.subject)),
    paragraph(text(`${l.quiz.gradeLine}: `, true), text(doc.grade)),
    paragraph(text(`${l.quiz.topicLine}: `, true), text(doc.topic)),
  ];
  if (doc.learningObjectives.length > 0) content.push(heading(2, l.quiz.learningObjectives), bullets(doc.learningObjectives.map((o) => `${o.code} ${o.text}`)));
  for (const t of doc.tickets) {
    content.push(heading(2, fmt(l.tk.ticketTitle, { n: String(t.number) })), {
      type: "table",
      content: [
        { type: "tableRow", content: [l.quiz.colNumber, l.tk.question, l.tk.answer, l.tk.criteria].map((h) => cell("tableHeader", h)) },
        ...t.questions.map((q) => ({
          type: "tableRow",
          content: [String(q.number), q.type === "practice" ? `${l.tk.practiceLabel}. ${q.text}` : q.text, q.answer, q.criteria].map((v) => cell("tableCell", v)),
        })),
      ],
    });
  }
  if (doc.sources.length > 0) content.push(heading(2, l.quiz.sources), bullets(doc.sources.map((s) => s.title)));
  return { type: "doc", content };
}
