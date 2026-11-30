import { describe, expect, it } from "vitest";
import type { DocNode } from "@/lib/ksp-doc";
import { methodicalDoc, totalMinutes, validateMethodicalForm, type MethodicalDocument, type MethodicalForm } from "@/lib/methodical";
import en from "../../messages/en.json";
import kk from "../../messages/kk.json";
import ru from "../../messages/ru.json";

const m: MethodicalDocument = {
  title: "Методическая разработка: Телеграмма",
  subject: "Русская литература",
  grade: "7",
  topic: "Телеграмма",
  kind: "development",
  annotation: "Для учителей 7 класса.",
  goals: ["Понять замысел автора"],
  sections: [
    { heading: "Пояснительная записка", text: "Первый абзац.\n\nВторой абзац.", points: ["Пункт А"] },
    { heading: "Подготовка", text: "Текст.", points: [] },
    { heading: "Оценивание", text: "Текст.", points: [] },
  ],
  stages: [
    { name: "Организационный момент", minutes: 5, teacherActivity: "Приветствует", studentActivity: "Готовятся" },
    { name: "Работа с текстом", minutes: 30, teacherActivity: "Задаёт вопросы", studentActivity: "Отвечают" },
  ],
  resources: ["Учебник"],
  expectedResults: ["Ученики объясняют замысел"],
  learningObjectives: [],
  sources: [{ id: "s1", title: "Программа" }],
  warnings: [],
};
const labels = { met: ru.methodical, quiz: ru.quiz };

function walk(doc: DocNode, visit: (n: DocNode) => void) {
  visit(doc);
  for (const c of doc.content ?? []) walk(c, visit);
}

function texts(doc: DocNode): string[] {
  const out: string[] = [];
  walk(doc, (n) => {
    if (n.type === "text" && typeof n.text === "string") out.push(n.text);
  });
  return out;
}

describe("methodical", () => {
  it("validates the form", () => {
    const form: MethodicalForm = { subject: "Литература", grade: "7", topic: "Телеграмма", kind: "development", notes: "", language: "ru" };
    expect(validateMethodicalForm(form)).toEqual({});
    expect(validateMethodicalForm({ ...form, kind: "recommendations" })).toEqual({});
    expect(validateMethodicalForm({ ...form, kind: "essay" as MethodicalForm["kind"] }).kind).toBe("unsupported");
    expect(validateMethodicalForm({ ...form, grade: "" }).grade).toBe("required");
  });

  it("sums the stage minutes", () => {
    expect(totalMinutes(m)).toBe(35);
  });

  it("builds one document with sections and a stage table", () => {
    const doc = methodicalDoc(m, labels);
    const all = texts(doc);
    for (const t of ["Аннотация", "Цели", "Понять замысел автора", "Пояснительная записка", "Первый абзац.", "Второй абзац.", "Пункт А", "Ход проведения", "Деятельность учителя", "Работа с текстом", "Всего: 35 мин", "Ресурсы и оборудование", "Ожидаемые результаты", "Программа"]) {
      expect(all).toContain(t);
    }
    const rows: DocNode[] = [];
    walk(doc, (n) => {
      if (n.type === "tableRow") rows.push(n);
    });
    expect(rows).toHaveLength(3); // шапка + 2 этапа
  });

  it("recommendations have no stage table", () => {
    const doc = methodicalDoc({ ...m, kind: "recommendations", stages: [] }, labels);
    const types: string[] = [];
    walk(doc, (n) => types.push(n.type));
    expect(types).not.toContain("table");
    expect(texts(doc)).not.toContain("Ход проведения");
  });

  it("has the same methodical keys in every language", () => {
    expect(Object.keys(kk.methodical).sort()).toEqual(Object.keys(ru.methodical).sort());
    expect(Object.keys(en.methodical).sort()).toEqual(Object.keys(ru.methodical).sort());
    expect(Object.keys(en.methodical.errors).sort()).toEqual(Object.keys(ru.methodical.errors).sort());
  });
});
