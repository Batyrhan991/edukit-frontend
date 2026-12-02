import type { Schemas } from "./api/browser";

/**
 * Презентация в схеме slides-v1 (ADR-0057): холст 960×540, элементы «текст» и «фигура» с координатами.
 * Сервер проверяет ту же схему; здесь — раскладка ответа AI по шаблону и общие типы для просмотра и редактора.
 */
export const SLIDE_W = 960;
export const SLIDE_H = 540;

export type ThemeId = "ocean" | "classic" | "bright" | "navy" | "nature" | "sunset";
export const THEMES: readonly ThemeId[] = ["ocean", "classic", "bright", "navy", "nature", "sunset"];

export type TextElement = {
  id: string;
  type: "text";
  x: number;
  y: number;
  w: number;
  h: number;
  text: string;
  role: "title" | "subtitle" | "body" | "caption";
  fontSize?: number;
  bold?: boolean;
  italic?: boolean;
  align?: "left" | "center" | "right";
  color?: string;
  bullets?: boolean;
};

export type ShapeElement = {
  id: string;
  type: "shape";
  x: number;
  y: number;
  w: number;
  h: number;
  shape: "rect" | "ellipse";
  fill?: string | null;
  stroke?: string | null;
};

/** Картинка с открытой лицензией (ADR-0059): своя сохранённая картинка и обязательная подпись автора и лицензии. */
export type ImageElement = {
  id: string;
  type: "image";
  x: number;
  y: number;
  w: number;
  h: number;
  imageId: string;
  credit: string;
};

export type SlideElement = TextElement | ShapeElement | ImageElement;

/** Высота полоски подписи внизу рамки картинки и размер её шрифта (как в PPTX и PDF). */
export const CREDIT_HEIGHT = 18;
export const CREDIT_FONT = 9;

/** Картинка вписывается в рамку целиком с сохранением пропорций, по центру (как в PPTX и PDF). */
export function fitImage(box: { x: number; y: number; w: number; h: number }, width: number, height: number) {
  if (width <= 0 || height <= 0) return box;
  const scale = Math.min(box.w / width, box.h / height);
  const w = width * scale;
  const h = height * scale;
  return { x: box.x + (box.w - w) / 2, y: box.y + (box.h - h) / 2, w, h };
}

export const imageUrl = (imageId: string) => `/api/v1/images/${encodeURIComponent(imageId)}`;

export type Slide = {
  id: string;
  layout: "title" | "bullets" | "two_columns" | "quote" | "blank";
  background?: string;
  notes?: string;
  elements: SlideElement[];
};

export type Deck = { type: "slides"; theme: ThemeId; slides: Slide[] };

export type PresentationDocument = Schemas["PresentationDocument"];
type AiSlide = PresentationDocument["slides"][number];

/**
 * Цвета шаблона: фон, фон титульного слайда, заголовок, текст, акцент, текст на титульном, мягкий тон (подложки и
 * декоративные круги) и глубокий тон (фигуры на титульном). Все восемь значений в шаблоне разные — смена шаблона
 * в редакторе переводит цвета по смыслу и обратно (ADR-0068).
 */
export type ThemeColors = {
  background: string;
  titleBackground: string;
  title: string;
  text: string;
  accent: string;
  titleText: string;
  soft: string;
  deep: string;
};

export const THEME_COLORS: Record<ThemeId, ThemeColors> = {
  ocean: { background: "#F8FAFC", titleBackground: "#0B213E", title: "#0B213E", text: "#0F172A", accent: "#2159D0", titleText: "#FFFFFF", soft: "#DCE8FB", deep: "#1E4169" },
  classic: { background: "#FFFFFF", titleBackground: "#F1F5F9", title: "#111827", text: "#334155", accent: "#64748B", titleText: "#0F172A", soft: "#E2E8F0", deep: "#CBD5E1" },
  bright: { background: "#FFFBEB", titleBackground: "#FDE68A", title: "#C2410C", text: "#1F2937", accent: "#F59E0B", titleText: "#7C2D12", soft: "#FEF3C7", deep: "#FCD34D" },
  navy: { background: "#0B213E", titleBackground: "#081522", title: "#FFFFFF", text: "#E2E8F0", accent: "#A8D1FF", titleText: "#F8FAFC", soft: "#16365F", deep: "#1E4169" },
  nature: { background: "#F7FBF4", titleBackground: "#14532D", title: "#166534", text: "#1F2937", accent: "#16A34A", titleText: "#FFFFFF", soft: "#DCFCE7", deep: "#15803D" },
  sunset: { background: "#FFF7F5", titleBackground: "#7C2D12", title: "#9A3412", text: "#1F2937", accent: "#EA580C", titleText: "#FFFFFF", soft: "#FFE4D6", deep: "#C2410C" },
};

/** Картинка, выбранная или нарисованная для слайда: id своей картинки, подпись и размеры. */
export type SlideImage = { id: string; credit: string; width: number; height: number };

/** Рамка картинки внутри области: пропорции картинки + полоска подписи снизу. */
export function imageFrame(area: { x: number; y: number; w: number; h: number }, img: SlideImage) {
  const fit = fitImage({ x: area.x, y: area.y, w: area.w, h: area.h - CREDIT_HEIGHT }, img.width, img.height);
  const r = (v: number) => Math.round(v);
  return { x: r(fit.x), y: r(fit.y), w: Math.max(40, r(fit.w)), h: r(fit.h + CREDIT_HEIGHT) };
}

/** Размер шрифта списка: чем больше текста, тем мельче (не меньше 16), чтобы список поместился в блок. */
export function bodyFontSize(items: readonly string[], boxHeight: number): number {
  const chars = items.reduce((sum, i) => sum + i.length, 0);
  const lines = items.length + Math.floor(chars / 60);
  const fit = Math.floor(boxHeight / Math.max(lines, 1) / 1.5);
  return Math.max(16, Math.min(28, fit));
}

/** «Слева / Справа» из подзаголовка — названия колонок; если разделителя нет — без названий. */
export function columnHeadings(subtitle: string): [string, string] | null {
  const parts = subtitle.split("/").map((p) => p.trim());
  return parts.length === 2 && parts[0] && parts[1] ? [parts[0], parts[1]] : null;
}

function text(id: string, box: [number, number, number, number], value: string, role: TextElement["role"], style: Partial<TextElement>): TextElement {
  const [x, y, w, h] = box;
  return { id, type: "text", x, y, w, h, text: value, role, ...style };
}

const shape = (id: string, box: [number, number, number, number], fill: string, kind: ShapeElement["shape"] = "rect"): ShapeElement => {
  const [x, y, w, h] = box;
  return { id, type: "shape", x, y, w, h, shape: kind, fill, stroke: null };
};

/**
 * Один слайд ответа AI → слайд с элементами по шаблону (ADR-0068): полоса акцента слева, линия под заголовком,
 * декоративные круги и подложки в мягком тоне, на титульном — композиция из кругов или картинка. Если для слайда есть
 * картинка, текст сужается, а картинка встаёт справа в рамке с подписью. Пустые тексты не добавляются.
 */
export function layoutSlide(s: AiSlide, theme: ThemeId, image?: SlideImage): Slide {
  const c = THEME_COLORS[theme];
  const id = `s${s.number}`;
  const base = { id, notes: s.notes, background: c.background };
  const stripe = shape("stripe", [0, 0, 14, SLIDE_H], c.accent);
  const dot = shape("dot", [868, 28, 56, 56], c.soft, "ellipse");
  const title = (w = 780, y = 40) => text("title", [60, y, w, 80], s.title, "title", { fontSize: 34, bold: true, color: c.title });
  const accent = shape("accent", [60, 122, 120, 6], c.accent);
  const picture = (area: { x: number; y: number; w: number; h: number }): SlideElement[] => {
    if (!image) return [];
    const frame = imageFrame(area, image);
    return [
      shape("image-back", [Math.min(frame.x + 14, SLIDE_W - frame.w), Math.min(frame.y + 14, SLIDE_H - frame.h), frame.w, frame.h], c.soft),
      { id: "image", type: "image", ...frame, imageId: image.id, credit: image.credit },
    ];
  };

  switch (s.layout) {
    case "title":
      return {
        ...base,
        layout: "title",
        background: c.titleBackground,
        elements: [
          ...(image
            ? picture({ x: 560, y: 70, w: 340, h: 400 })
            : [shape("circle-big", [600, 110, 300, 300], c.deep, "ellipse"), shape("circle-small", [540, 390, 90, 90], c.accent, "ellipse")]),
          shape("band", [70, 132, 80, 8], c.accent),
          text("title", [70, 150, 470, 160], s.title, "title", { fontSize: 42, bold: true, color: c.titleText }),
          ...(s.subtitle ? [text("subtitle", [70, 320, 470, 80], s.subtitle, "subtitle", { fontSize: 22, color: c.titleText })] : []),
        ],
      };
    case "two_columns": {
      const headings = columnHeadings(s.subtitle);
      const top = headings ? 196 : 160;
      const size = bodyFontSize([...s.left, ...s.right], 280);
      return {
        ...base,
        layout: "two_columns",
        elements: [
          stripe,
          dot,
          shape("left-panel", [60, top - 16, 400, 510 - top], c.soft),
          shape("right-panel", [500, top - 16, 400, 510 - top], c.soft),
          title(),
          accent,
          ...(headings
            ? [
                text("left-head", [60, 146, 400, 44], headings[0], "subtitle", { fontSize: 22, bold: true, color: c.accent }),
                text("right-head", [500, 146, 400, 44], headings[1], "subtitle", { fontSize: 22, bold: true, color: c.accent }),
              ]
            : []),
          text("left", [80, top, 360, 480 - top], s.left.join("\n"), "body", { fontSize: size, bullets: true, color: c.text }),
          text("right", [520, top, 360, 480 - top], s.right.join("\n"), "body", { fontSize: size, bullets: true, color: c.text }),
        ],
      };
    }
    case "quote":
      return {
        ...base,
        layout: "quote",
        elements: [
          stripe,
          shape("panel", [60, 120, 840, 330], c.soft),
          shape("bar", [90, 160, 8, 220], c.accent),
          ...(s.title ? [title(780, 30)] : []),
          text("quote", [120, 150, 740, 230], s.text, "body", { fontSize: 30, italic: true, color: c.text }),
          ...(s.subtitle ? [text("author", [120, 390, 740, 50], `— ${s.subtitle}`, "caption", { fontSize: 20, align: "right", color: c.accent })] : []),
        ],
      };
    default: {
      const width = image ? 480 : 840;
      return {
        ...base,
        layout: "bullets",
        elements: [
          stripe,
          dot,
          title(),
          accent,
          ...picture({ x: 580, y: 150, w: 320, h: 330 }),
          text("body", [60, 150, width, 350], s.bullets.join("\n"), "body", { fontSize: bodyFontSize(s.bullets, image ? 260 : 350), bullets: true, color: c.text }),
        ],
      };
    }
  }
}

/** Ответ генератора → презентация в схеме slides-v1. */
export function presentationToDeck(p: PresentationDocument, theme: ThemeId, images: Partial<Record<number, SlideImage>> = {}): Deck {
  return { type: "slides", theme, slides: p.slides.map((s) => layoutSlide(s, theme, images[Number(s.number)])) };
}

/** Колонки и строки текста-списка: строка = пункт. */
export function lines(value: string): string[] {
  return value.split("\n").filter((l) => l.trim());
}

export type PresentationForm = {
  subject: string;
  grade: string;
  topic: string;
  slideCount: string;
  theme: ThemeId;
  notes: string;
  language: "kk" | "ru" | "en";
};

/** Проверка до отправки — те же правила, что на сервере (ADR-0057); окончательно решает сервер. */
export function validatePresentationForm(form: PresentationForm): Record<string, string> {
  const errors: Record<string, string> = {};
  if (!form.subject.trim()) errors.subject = "required";
  if (!form.grade.trim()) errors.grade = "required";
  if (!form.topic.trim()) errors.topic = "required";
  const n = Number(form.slideCount);
  if (!Number.isInteger(n) || n < 5 || n > 20) errors.slideCount = "out_of_range";
  if (!THEMES.includes(form.theme)) errors.theme = "unsupported";
  return errors;
}

/** Содержимое документа — презентация? (ответ сервера отдаёт contentSchema). */
export function isDeck(value: unknown): value is Deck {
  return typeof value === "object" && value !== null && (value as { type?: unknown }).type === "slides" && Array.isArray((value as { slides?: unknown }).slides);
}
