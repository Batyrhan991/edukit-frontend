import { describe, expect, it } from "vitest";
import type { DocNode } from "@/lib/ksp-doc";
import { lectureDoc, paragraphsOf, validateLectureForm, type LectureDocument, type LectureForm } from "@/lib/lecture";
import en from "../../messages/en.json";
import kk from "../../messages/kk.json";
import ru from "../../messages/ru.json";

const lc: LectureDocument = {
  title: "Конспект: Телеграмма",
  subject: "Русская литература",
  grade: "7",
  topic: "Телеграмма",
  plan: ["Автор", "Сюжет", "Смысл"],
  sections: [
    { heading: "Автор", text: "Первый абзац.\n\nВторой абзац.", keyPoints: ["Паустовский"] },
    { heading: "Сюжет", text: "Текст.", keyPoints: ["Настя"] },
    { heading: "Смысл", text: "Текст.", keyPoints: [] },
  ],
  glossary: [{ term: "Рассказ", definition: "небольшое произведение" }],
  questions: ["Кто автор?", "О чём рассказ?"],
  learningObjectives: [{ code: "7.1.1.1", text: "понимать текст" }],
  sources: [{ id: "s1", title: "Программа" }],
  warnings: [],
};

function texts(doc: DocNode): string[] {
  const out: string[] = [];
  const walk = (n: DocNode) => {
    if (n.type === "text" && typeof n.text === "string") out.push(n.text);
    for (const c of n.content ?? []) walk(c);
  };
  walk(doc);
  return out;
}

function types(doc: DocNode): string[] {
  const out: string[] = [];
  const walk = (n: DocNode) => {
    out.push(n.type);
    for (const c of n.content ?? []) walk(c);
  };
  walk(doc);
  return out;
}

describe("lecture", () => {
  it("validates the form", () => {
    const form: LectureForm = { subject: "Литература", grade: "7", topic: "Телеграмма", format: "notes", length: "medium", notes: "", language: "ru" };
    expect(validateLectureForm(form)).toEqual({});
    expect(validateLectureForm({ ...form, topic: " " }).topic).toBe("required");
    expect(validateLectureForm({ ...form, length: "huge" as LectureForm["length"] }).length).toBe("unsupported");
    expect(validateLectureForm({ ...form, format: "essay" as LectureForm["format"] }).format).toBe("unsupported");
  });

  it("splits section text into paragraphs", () => {
    expect(paragraphsOf("Один.\n\n  Два.\n \nТри.")).toEqual(["Один.", "Два.", "Три."]);
    expect(paragraphsOf("  ")).toEqual([]);
  });

  it("builds one document with plan, sections, glossary and questions", () => {
    const doc = lectureDoc(lc, { lc: ru.lecture, quiz: ru.quiz });
    const all = texts(doc);
    for (const t of ["План", "1. Автор", "3. Смысл", "Первый абзац.", "Второй абзац.", "Главное:", "Паустовский", "Словарь", "Рассказ", "Вопросы для закрепления", "Кто автор?", "Программа", "7.1.1.1 понимать текст"]) {
      expect(all).toContain(t);
    }
    expect(types(doc).filter((t) => t === "orderedList")).toHaveLength(2);
    // У раздела без главных мыслей нет пустой подписи «Главное:»
    expect(all.filter((t) => t === "Главное:")).toHaveLength(2);
  });

  it("has the same lecture keys in every language", () => {
    expect(Object.keys(kk.lecture).sort()).toEqual(Object.keys(ru.lecture).sort());
    expect(Object.keys(en.lecture).sort()).toEqual(Object.keys(ru.lecture).sort());
    expect(Object.keys(en.lecture.errors).sort()).toEqual(Object.keys(ru.lecture.errors).sort());
  });
});
