import { describe, expect, it } from "vitest";
import type { DocNode } from "@/lib/ksp-doc";
import { labKeyDoc, labStudentDoc, stepsTitle, totalPoints, validateLabForm, type LabDocument, type LabForm } from "@/lib/lab";
import en from "../../messages/en.json";
import kk from "../../messages/kk.json";
import ru from "../../messages/ru.json";

const lab: LabDocument = {
  title: "Лабораторная работа: Плотность",
  subject: "Физика",
  grade: "8",
  topic: "Плотность",
  kind: "lab",
  goal: "Измерить плотность тела.",
  equipment: ["Весы", "Мензурка"],
  safety: ["Осторожно со стеклом."],
  theory: "Плотность — масса единицы объёма.\n\nρ = m / V",
  steps: [
    { number: 1, text: "Взвесьте тело.", expected: "СЕКРЕТ-ШАГ-1" },
    { number: 2, text: "Измерьте объём.", expected: "СЕКРЕТ-ШАГ-2" },
    { number: 3, text: "Вычислите плотность.", expected: "СЕКРЕТ-ШАГ-3" },
  ],
  resultTable: { columns: ["m, г", "V, см³", "ρ, г/см³"], rows: 2 },
  questions: [
    { text: "Что такое плотность?", answer: "СЕКРЕТ-ОТВЕТ-1" },
    { text: "Единица плотности?", answer: "СЕКРЕТ-ОТВЕТ-2" },
  ],
  conclusion: "СЕКРЕТ-ВЫВОД",
  criteria: [
    { text: "Измерения", points: 2 },
    { text: "Расчёт", points: 3 },
  ],
  learningObjectives: [],
  sources: [{ id: "s1", title: "Программа" }],
  warnings: [],
};
const labels = { lab: ru.lab, quiz: ru.quiz };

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

describe("lab", () => {
  it("validates the form", () => {
    const form: LabForm = { subject: "Физика", grade: "8", topic: "Плотность", kind: "lab", notes: "", language: "ru" };
    expect(validateLabForm(form)).toEqual({});
    expect(validateLabForm({ ...form, kind: "practical" })).toEqual({});
    expect(validateLabForm({ ...form, kind: "essay" as LabForm["kind"] }).kind).toBe("unsupported");
    expect(validateLabForm({ ...form, subject: "" }).subject).toBe("required");
  });

  it("names the steps by kind and sums the criteria", () => {
    expect(stepsTitle(lab, ru.lab)).toBe("Ход работы");
    expect(stepsTitle({ ...lab, kind: "practical" }, ru.lab)).toBe("Задания");
    expect(totalPoints(lab)).toBe(5);
  });

  it("student sheet has the procedure and an empty table but no answers", () => {
    const doc = labStudentDoc(lab, labels);
    const all = texts(doc);
    for (const t of ["Цель работы", "Оборудование", "Весы", "Техника безопасности", "Краткая теория", "ρ = m / V", "Ход работы", "Взвесьте тело.", "Таблица результатов", "ρ, г/см³", "Контрольные вопросы", "1. Что такое плотность?", "Критерии оценивания", "Всего баллов: 5"]) {
      expect(all).toContain(t);
    }
    expect(all.join("\n")).not.toContain("СЕКРЕТ");
    const rows: DocNode[] = [];
    walk(doc, (n) => {
      if (n.type === "tableRow") rows.push(n);
    });
    expect(rows).toHaveLength(3); // шапка + 2 пустые строки
  });

  it("practical work without a table has no table and no equipment section", () => {
    const practical: LabDocument = { ...lab, kind: "practical", equipment: [], safety: [], resultTable: { columns: [], rows: 0 } };
    const doc = labStudentDoc(practical, labels);
    const types: string[] = [];
    walk(doc, (n) => types.push(n.type));
    expect(types).not.toContain("table");
    expect(texts(doc)).not.toContain("Оборудование");
    expect(texts(doc)).toContain("Задания");
  });

  it("key has expected results, answers and the conclusion", () => {
    const all = texts(labKeyDoc(lab, labels)).join("\n");
    for (const secret of ["СЕКРЕТ-ШАГ-1", "СЕКРЕТ-ШАГ-3", "СЕКРЕТ-ОТВЕТ-2", "СЕКРЕТ-ВЫВОД"]) expect(all).toContain(secret);
    expect(all).toContain("Ключ: Лабораторная работа: Плотность");
    expect(all).toContain("Ожидаемый вывод");
  });

  it("has the same lab keys in every language", () => {
    expect(Object.keys(kk.lab).sort()).toEqual(Object.keys(ru.lab).sort());
    expect(Object.keys(en.lab).sort()).toEqual(Object.keys(ru.lab).sort());
    expect(Object.keys(en.lab.errors).sort()).toEqual(Object.keys(ru.lab.errors).sort());
  });
});
