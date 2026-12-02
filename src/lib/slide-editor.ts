import {
  CREDIT_HEIGHT,
  layoutSlide,
  SLIDE_H,
  SLIDE_W,
  THEME_COLORS,
  type Deck,
  type ImageElement,
  type ShapeElement,
  type Slide,
  type SlideElement,
  type TextElement,
  type ThemeId,
} from "./slides";

/**
 * Действия редактора слайдов (часть 4.2, ADR-0057). Чистые функции: каждая возвращает новую презентацию и соблюдает
 * правила схемы slides-v1, которые проверяет сервер (элементы внутри холста, разные id, размер шрифта 8–96, до 60 слайдов
 * и 40 элементов). Интерфейс только вызывает их.
 */
export const MAX_SLIDES = 60;
export const MAX_ELEMENTS = 40;
export const MIN_SIZE = 10;

/** Новый id, которого ещё нет в списке: prefix-1, prefix-2… */
export function freshId(prefix: string, taken: Iterable<string>): string {
  const used = new Set(taken);
  for (let i = 1; ; i++) {
    const id = `${prefix}-${i}`;
    if (!used.has(id)) return id;
  }
}

const round = (v: number) => Math.round(v * 10) / 10;

/** Положение и размер внутри холста: размер не меньше MIN_SIZE и не больше холста, край не выходит за слайд. */
export function clampBox<T extends SlideElement>(e: T): T {
  const w = round(Math.min(Math.max(e.w, MIN_SIZE), SLIDE_W));
  const h = round(Math.min(Math.max(e.h, MIN_SIZE), SLIDE_H));
  const x = round(Math.min(Math.max(e.x, 0), SLIDE_W - w));
  const y = round(Math.min(Math.max(e.y, 0), SLIDE_H - h));
  return { ...e, x, y, w, h };
}

function mapSlide(deck: Deck, slideId: string, fn: (s: Slide) => Slide): Deck {
  return { ...deck, slides: deck.slides.map((s) => (s.id === slideId ? fn(s) : s)) };
}

/** Новый слайд по макету и цветам шаблона — после указанного. Тексты-заготовки — на языке интерфейса. */
export function addSlide(deck: Deck, afterId: string | null, layout: "title" | "bullets" | "two_columns" | "quote", placeholders: { title: string; body: string }): Deck {
  if (deck.slides.length >= MAX_SLIDES) return deck;
  const base = layoutSlide(
    {
      number: 1,
      layout,
      title: placeholders.title,
      subtitle: "",
      bullets: layout === "bullets" ? [placeholders.body] : [],
      left: layout === "two_columns" ? [placeholders.body] : [],
      right: layout === "two_columns" ? [placeholders.body] : [],
      text: layout === "quote" ? placeholders.body : "",
      notes: "",
      imageQuery: "",
    },
    deck.theme,
  );
  const slide: Slide = { ...base, id: freshId("s", deck.slides.map((s) => s.id)), notes: "" };
  const index = afterId ? deck.slides.findIndex((s) => s.id === afterId) + 1 : deck.slides.length;
  const slides = [...deck.slides];
  slides.splice(index <= 0 ? deck.slides.length : index, 0, slide);
  return { ...deck, slides };
}

export function duplicateSlide(deck: Deck, slideId: string): Deck {
  if (deck.slides.length >= MAX_SLIDES) return deck;
  const index = deck.slides.findIndex((s) => s.id === slideId);
  if (index < 0) return deck;
  const copy: Slide = { ...structuredClone(deck.slides[index]), id: freshId("s", deck.slides.map((s) => s.id)) };
  const slides = [...deck.slides];
  slides.splice(index + 1, 0, copy);
  return { ...deck, slides };
}

/** Последний слайд не удаляется: в презентации всегда хотя бы один слайд. */
export function removeSlide(deck: Deck, slideId: string): Deck {
  if (deck.slides.length <= 1) return deck;
  return { ...deck, slides: deck.slides.filter((s) => s.id !== slideId) };
}

export function moveSlide(deck: Deck, slideId: string, delta: -1 | 1): Deck {
  const index = deck.slides.findIndex((s) => s.id === slideId);
  const target = index + delta;
  if (index < 0 || target < 0 || target >= deck.slides.length) return deck;
  const slides = [...deck.slides];
  [slides[index], slides[target]] = [slides[target], slides[index]];
  return { ...deck, slides };
}

export function setNotes(deck: Deck, slideId: string, notes: string): Deck {
  return mapSlide(deck, slideId, (s) => ({ ...s, notes: notes.slice(0, 3000) }));
}

/** Изменить элемент: текст обрезается до 2000 символов, шрифт — в пределах 8–96, рамка — внутри холста. */
export function updateElement(deck: Deck, slideId: string, elementId: string, patch: Partial<TextElement> | Partial<ShapeElement>): Deck {
  return mapSlide(deck, slideId, (s) => ({
    ...s,
    elements: s.elements.map((e) => {
      if (e.id !== elementId) return e;
      const next = { ...e, ...patch, id: e.id, type: e.type } as SlideElement;
      if (next.type === "text") {
        next.text = next.text.slice(0, 2000);
        if (next.fontSize !== undefined) next.fontSize = Math.round(Math.min(96, Math.max(8, next.fontSize)));
      }
      return clampBox(next);
    }),
  }));
}

export function addText(deck: Deck, slideId: string, text: string): { deck: Deck; id: string | null } {
  const slide = deck.slides.find((s) => s.id === slideId);
  if (!slide || slide.elements.length >= MAX_ELEMENTS) return { deck, id: null };
  const id = freshId("text", slide.elements.map((e) => e.id));
  const element: TextElement = { id, type: "text", x: 280, y: 230, w: 400, h: 80, text, role: "body", fontSize: 24, color: THEME_COLORS[deck.theme].text };
  return { deck: mapSlide(deck, slideId, (s) => ({ ...s, elements: [...s.elements, element] })), id };
}

export function addShape(deck: Deck, slideId: string, shape: "rect" | "ellipse"): { deck: Deck; id: string | null } {
  const slide = deck.slides.find((s) => s.id === slideId);
  if (!slide || slide.elements.length >= MAX_ELEMENTS) return { deck, id: null };
  const id = freshId(shape, slide.elements.map((e) => e.id));
  const element: ShapeElement = { id, type: "shape", x: 380, y: 170, w: 200, h: 200, shape, fill: THEME_COLORS[deck.theme].accent, stroke: null };
  return { deck: mapSlide(deck, slideId, (s) => ({ ...s, elements: [...s.elements, element] })), id };
}

/** Картинки в презентации — не больше 100 разных (правило сервера). */
export const MAX_IMAGES = 100;

/**
 * Вставить сохранённую картинку: рамка по пропорциям картинки шириной до 480 (и не выше 360), по центру слайда;
 * подпись автора и лицензии — как выдал сервер (менять её нельзя).
 */
export function addImage(deck: Deck, slideId: string, image: { id: string; credit: string; width: number; height: number }): { deck: Deck; id: string | null } {
  const slide = deck.slides.find((s) => s.id === slideId);
  const distinct = new Set(deck.slides.flatMap((s) => s.elements.flatMap((e) => (e.type === "image" ? [e.imageId] : []))));
  if (!slide || slide.elements.length >= MAX_ELEMENTS || (!distinct.has(image.id) && distinct.size >= MAX_IMAGES)) return { deck, id: null };
  const ratio = image.width > 0 && image.height > 0 ? image.width / image.height : 4 / 3;
  let w = 480;
  let h = w / ratio + CREDIT_HEIGHT;
  if (h > 360) {
    h = 360;
    w = (h - CREDIT_HEIGHT) * ratio;
  }

  const id = freshId("image", slide.elements.map((e) => e.id));
  const element = clampBox<ImageElement>({ id, type: "image", x: (SLIDE_W - w) / 2, y: (SLIDE_H - h) / 2, w, h, imageId: image.id, credit: image.credit });
  return { deck: mapSlide(deck, slideId, (s) => ({ ...s, elements: [...s.elements, element] })), id };
}

export function removeElement(deck: Deck, slideId: string, elementId: string): Deck {
  return mapSlide(deck, slideId, (s) => ({ ...s, elements: s.elements.filter((e) => e.id !== elementId) }));
}

/** Порядок наложения: вперёд — элемент рисуется поверх остальных; назад — под ними. */
export function reorderElement(deck: Deck, slideId: string, elementId: string, toFront: boolean): Deck {
  return mapSlide(deck, slideId, (s) => {
    const element = s.elements.find((e) => e.id === elementId);
    if (!element) return s;
    const rest = s.elements.filter((e) => e.id !== elementId);
    return { ...s, elements: toFront ? [...rest, element] : [element, ...rest] };
  });
}

/**
 * Сменить шаблон. Цвета меняются по смыслу, а не по одному совпадению значения (в шаблоне один цвет может быть и фоном
 * титульного слайда, и цветом заголовков): фон — как фон, текст на титульном — как текст титульного, заголовок — как
 * заголовок, акцентные фигуры — как акцент. Цвета, которые учитель выбрал сам, остаются.
 */
export function applyTheme(deck: Deck, theme: ThemeId): Deck {
  if (deck.theme === theme) return deck;
  const from = THEME_COLORS[deck.theme];
  const to = THEME_COLORS[theme];
  const same = (a: string | null | undefined, b: string) => !!a && a.toUpperCase() === b.toUpperCase();
  const pick = (c: string | null | undefined, keys: (keyof typeof from)[]) => {
    const key = keys.find((k) => same(c, from[k]));
    return key ? to[key] : c;
  };

  return {
    ...deck,
    theme,
    slides: deck.slides.map((s) => {
      const titleSlide = s.layout === "title";
      return {
        ...s,
        background: pick(s.background, titleSlide ? ["titleBackground", "background"] : ["background", "titleBackground"]) ?? undefined,
        elements: s.elements.map((e) =>
          e.type === "image"
            ? e
            : e.type === "text"
              ? { ...e, color: pick(e.color, titleSlide ? ["titleText", "title", "text", "accent"] : ["title", "text", "accent", "titleText"]) ?? undefined }
              : { ...e, fill: pick(e.fill, ["accent", "soft", "deep", "background", "titleBackground"]), stroke: pick(e.stroke, ["accent", "title", "text"]) },
        ),
      };
    }),
  };
}

/** Цвета, которые предлагаются в панели: цвета шаблона и нейтральные. */
export function palette(theme: ThemeId): string[] {
  const c = THEME_COLORS[theme];
  return [...new Set([c.title, c.text, c.accent, c.background, c.titleBackground, c.titleText, c.soft, c.deep, "#FFFFFF", "#000000", "#B91C1C", "#15803D"].map((v) => v.toUpperCase()))];
}

/** История правок для «Отменить» и «Повторить»: до 50 шагов. */
export type History = { past: Deck[]; present: Deck; future: Deck[] };

export const historyOf = (deck: Deck): History => ({ past: [], present: deck, future: [] });

export function commit(h: History, next: Deck): History {
  if (next === h.present) return h;
  return { past: [...h.past, h.present].slice(-50), present: next, future: [] };
}

export function undo(h: History): History {
  const previous = h.past.at(-1);
  return previous ? { past: h.past.slice(0, -1), present: previous, future: [h.present, ...h.future] } : h;
}

export function redo(h: History): History {
  const next = h.future[0];
  return next ? { past: [...h.past, h.present], present: next, future: h.future.slice(1) } : h;
}
