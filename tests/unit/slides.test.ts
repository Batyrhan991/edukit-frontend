import { describe, expect, it } from "vitest";
import {
  bodyFontSize,
  columnHeadings,
  isDeck,
  presentationToDeck,
  SLIDE_H,
  SLIDE_W,
  THEMES,
  validatePresentationForm,
  type PresentationDocument,
  type PresentationForm,
} from "@/lib/slides";
import en from "../../messages/en.json";
import kk from "../../messages/kk.json";
import ru from "../../messages/ru.json";

const slide = (number: number, layout: string, extra: Partial<PresentationDocument["slides"][number]> = {}) => ({
  number,
  layout,
  title: `Слайд ${number}`,
  subtitle: "",
  bullets: [] as string[],
  left: [] as string[],
  right: [] as string[],
  text: "",
  notes: `Заметки ${number}`,
  imageQuery: "",
  ...extra,
});

const pres: PresentationDocument = {
  title: "Презентация: Телеграмма",
  subject: "Русская литература",
  grade: "7",
  topic: "Телеграмма",
  slides: [
    slide(1, "title", { subtitle: "Русская литература, 7" }),
    slide(2, "bullets", { bullets: ["Первый пункт", "Второй пункт", "x".repeat(200)] }),
    slide(3, "two_columns", { subtitle: "Настя / Катерина Петровна", left: ["Город"], right: ["Деревня", "Ожидание"] }),
    slide(4, "quote", { title: "", text: "Цитата из рассказа.", subtitle: "К. Паустовский" }),
    slide(5, "bullets", { bullets: Array.from({ length: 6 }, (_, i) => `Длинный пункт ${i} `.repeat(10)) }),
  ],
  learningObjectives: [],
  sources: [],
  warnings: [],
};

const color = /^#[0-9A-F]{6}$/i;

describe("slides", () => {
  it("validates the form", () => {
    const form: PresentationForm = { subject: "Литература", grade: "7", topic: "Телеграмма", slideCount: "10", theme: "ocean", notes: "", language: "ru" };
    expect(validatePresentationForm(form)).toEqual({});
    expect(validatePresentationForm({ ...form, slideCount: "4" }).slideCount).toBe("out_of_range");
    expect(validatePresentationForm({ ...form, slideCount: "21" }).slideCount).toBe("out_of_range");
    expect(validatePresentationForm({ ...form, theme: "neon" as PresentationForm["theme"] }).theme).toBe("unsupported");
  });

  it.each(THEMES)("theme %s produces slides that follow the server rules (slides-v1)", (theme) => {
    const deck = presentationToDeck(pres, theme);
    expect(isDeck(deck)).toBe(true);
    expect(deck.theme).toBe(theme);
    expect(deck.slides.map((s) => s.layout)).toEqual(["title", "bullets", "two_columns", "quote", "bullets"]);
    expect(new Set(deck.slides.map((s) => s.id)).size).toBe(deck.slides.length);
    for (const s of deck.slides) {
      expect(s.background).toMatch(color);
      expect(s.notes).toBeTruthy();
      expect(new Set(s.elements.map((e) => e.id)).size).toBe(s.elements.length);
      for (const e of s.elements) {
        expect(e.x).toBeGreaterThanOrEqual(0);
        expect(e.y).toBeGreaterThanOrEqual(0);
        expect(e.w).toBeGreaterThan(0);
        expect(e.h).toBeGreaterThan(0);
        expect(e.x + e.w).toBeLessThanOrEqual(SLIDE_W);
        expect(e.y + e.h).toBeLessThanOrEqual(SLIDE_H);
        if (e.type === "text") {
          expect(e.text.length).toBeLessThanOrEqual(2000);
          expect(e.fontSize).toBeGreaterThanOrEqual(8);
          expect(e.fontSize).toBeLessThanOrEqual(96);
          if (e.color) expect(e.color).toMatch(color);
        } else if (e.type === "shape" && e.fill) {
          expect(e.fill).toMatch(color);
        }
      }
    }
  });

  it("lays out the content of each layout", () => {
    const deck = presentationToDeck(pres, "ocean");
    const texts = (i: number) => deck.slides[i].elements.flatMap((e) => (e.type === "text" ? [e.text] : []));
    expect(texts(0)).toEqual(["Слайд 1", "Русская литература, 7"]);
    expect(texts(1)).toContain(["Первый пункт", "Второй пункт", "x".repeat(200)].join("\n"));
    expect(texts(2)).toEqual(expect.arrayContaining(["Настя", "Катерина Петровна", "Город", "Деревня\nОжидание"]));
    expect(texts(3)).toEqual(["Цитата из рассказа.", "— К. Паустовский"]); // у цитаты без заголовка нет пустого заголовка
  });

  it("shrinks long lists and reads column headings", () => {
    expect(bodyFontSize(["Коротко", "Ясно"], 350)).toBe(28);
    expect(bodyFontSize(Array.from({ length: 6 }, () => "x".repeat(200)), 350)).toBe(16);
    expect(columnHeadings("До / После")).toEqual(["До", "После"]);
    expect(columnHeadings("Без разделителя")).toBeNull();
    expect(columnHeadings("")).toBeNull();
  });

  it("has the same presentation keys in every language", () => {
    expect(Object.keys(kk.presentation).sort()).toEqual(Object.keys(ru.presentation).sort());
    expect(Object.keys(en.presentation).sort()).toEqual(Object.keys(ru.presentation).sort());
    expect(Object.keys(en.presentation.errors).sort()).toEqual(Object.keys(ru.presentation.errors).sort());
  });
});
