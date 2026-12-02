import { describe, expect, it } from "vitest";
import {
  bodyFontSize,
  columnHeadings,
  isDeck,
  presentationToDeck,
  SLIDE_H,
  SLIDE_W,
  THEME_COLORS,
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
// Широкая картинка для титульного, высокая — для списка (ADR-0068).
const images = {
  1: { id: "11111111-1111-1111-1111-111111111111", credit: "Фото: Автор, CC BY", width: 1600, height: 900 },
  2: { id: "22222222-2222-2222-2222-222222222222", credit: "Фото: Автор, CC0", width: 600, height: 1200 },
};

describe("slides", () => {
  it("validates the form", () => {
    const form: PresentationForm = { subject: "Литература", grade: "7", topic: "Телеграмма", slideCount: "10", theme: "ocean", notes: "", language: "ru" };
    expect(validatePresentationForm(form)).toEqual({});
    expect(validatePresentationForm({ ...form, slideCount: "4" }).slideCount).toBe("out_of_range");
    expect(validatePresentationForm({ ...form, slideCount: "21" }).slideCount).toBe("out_of_range");
    expect(validatePresentationForm({ ...form, theme: "neon" as PresentationForm["theme"] }).theme).toBe("unsupported");
  });

  it.each(THEMES.flatMap((t) => [[t, false], [t, true]] as const))("theme %s (images: %s) produces slides that follow the server rules (slides-v1)", (theme, withImages) => {
    const deck = presentationToDeck(pres, theme, withImages ? images : {});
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

  it("places picked pictures on the right and narrows the text", () => {
    const deck = presentationToDeck(pres, "nature", images);
    const image = (i: number) => deck.slides[i].elements.find((e) => e.type === "image");
    expect(image(0)).toMatchObject({ imageId: images[1].id, credit: images[1].credit });
    expect(image(1)).toMatchObject({ imageId: images[2].id });
    expect(image(2)).toBeUndefined();
    const body = deck.slides[1].elements.find((e) => e.id === "body")!;
    expect(body.x + body.w).toBeLessThanOrEqual(image(1)!.x);
    // Тексты слайда с картинкой те же, что и без неё.
    const texts = (d: typeof deck) => d.slides[0].elements.flatMap((e) => (e.type === "text" ? [e.text] : []));
    expect(texts(deck)).toEqual(texts(presentationToDeck(pres, "nature")));
  });

  it.each(THEMES)("theme %s has decoration colours apart from the others", (theme) => {
    // Мягкий и глубокий тона не совпадают с другими цветами шаблона — иначе смена шаблона спутает фигуры и текст.
    const { soft, deep, ...rest } = THEME_COLORS[theme];
    const others = Object.values(rest).map((v) => v.toUpperCase());
    expect(others).not.toContain(soft.toUpperCase());
    expect(others).not.toContain(deep.toUpperCase());
    expect(soft.toUpperCase()).not.toBe(deep.toUpperCase());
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
