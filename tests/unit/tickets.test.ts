import { describe, expect, it } from "vitest";
import type { DocNode } from "@/lib/ksp-doc";
import { questionLine, ticketsKeyDoc, ticketsStudentDoc, validateTicketsForm, type TicketsDocument, type TicketsForm } from "@/lib/tickets";
import en from "../../messages/en.json";
import kk from "../../messages/kk.json";
import ru from "../../messages/ru.json";

const q = (n: number, type: string, ticket: number) => ({ number: n, type, text: `Вопрос ${ticket}.${n}`, answer: `СЕКРЕТ-${ticket}.${n}`, criteria: `КРИТЕРИЙ-${ticket}.${n}` });

const doc: TicketsDocument = {
  title: "Экзаменационные билеты: литература",
  subject: "Русская литература",
  grade: "7",
  topic: "Телеграмма",
  instructions: "На подготовку — 15 минут.",
  tickets: [1, 2].map((t) => ({ number: t, questions: [q(1, "theory", t), q(2, "practice", t)] })),
  learningObjectives: [],
  sources: [{ id: "s1", title: "Программа" }],
  warnings: [],
};
const labels = { tk: ru.tickets, quiz: ru.quiz };

function texts(node: DocNode): string[] {
  const out: string[] = [];
  const walk = (n: DocNode) => {
    if (n.type === "text" && typeof n.text === "string") out.push(n.text);
    for (const c of n.content ?? []) walk(c);
  };
  walk(node);
  return out;
}

describe("tickets", () => {
  it("validates the form", () => {
    const form: TicketsForm = { subject: "Литература", grade: "7", topic: "Телеграмма", ticketCount: "10", questionsPerTicket: "3", practical: true, notes: "", language: "ru" };
    expect(validateTicketsForm(form)).toEqual({});
    expect(validateTicketsForm({ ...form, ticketCount: "4" }).ticketCount).toBe("out_of_range");
    expect(validateTicketsForm({ ...form, ticketCount: "31" }).ticketCount).toBe("out_of_range");
    expect(validateTicketsForm({ ...form, questionsPerTicket: "5" }).questionsPerTicket).toBe("out_of_range");
    expect(validateTicketsForm({ ...form, questionsPerTicket: "1" }).questionsPerTicket).toBe("out_of_range");
  });

  it("marks the practical task", () => {
    expect(questionLine(doc.tickets[0].questions[1], ru.tickets)).toBe("2. Практическое задание. Вопрос 1.2");
    expect(questionLine(doc.tickets[0].questions[0], ru.tickets)).toBe("1. Вопрос 1.1");
  });

  it("printed tickets have every ticket and no answers", () => {
    const all = texts(ticketsStudentDoc(doc, labels));
    expect(all).toContain("Билет № 1");
    expect(all).toContain("Билет № 2");
    expect(all).toContain("На подготовку — 15 минут.");
    expect(all.join("\n")).not.toMatch(/СЕКРЕТ|КРИТЕРИЙ/);
  });

  it("key has answers and criteria for every question", () => {
    const all = texts(ticketsKeyDoc(doc, labels)).join("\n");
    for (const t of [1, 2]) for (const n of [1, 2]) {
      expect(all).toContain(`СЕКРЕТ-${t}.${n}`);
      expect(all).toContain(`КРИТЕРИЙ-${t}.${n}`);
    }
    expect(all).toContain("Ключ: Экзаменационные билеты: литература");
  });

  it("has the same tickets keys in every language", () => {
    expect(Object.keys(kk.tickets).sort()).toEqual(Object.keys(ru.tickets).sort());
    expect(Object.keys(en.tickets).sort()).toEqual(Object.keys(ru.tickets).sort());
    expect(Object.keys(en.tickets.errors).sort()).toEqual(Object.keys(ru.tickets.errors).sort());
  });
});
