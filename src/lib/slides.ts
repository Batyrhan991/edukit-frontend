import type { Schemas } from "./api/browser";

/**
 * Презентация в схеме slides-v1 (ADR-0057): холст 960×540, элементы «текст» и «фигура» с координатами.
 * Сервер проверяет ту же схему; здесь — раскладка ответа AI по шаблону и общие типы для просмотра и редактора.
 */
export const SLIDE_W = 960;
export const SLIDE_H = 540;

export type ThemeId = "ocean" | "classic" | "bright";
export const THEMES: readonly ThemeId[] = ["ocean", "classic", "bright"];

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

/** Цвета шаблона: фон, фон титульного слайда, заголовок, текст, акцент, текст на титульном. */
export type ThemeColors = { background: string; titleBackground: string; title: string; text: string; accent: string; titleText: string };

export const THEME_COLORS: Record<ThemeId, ThemeColors> = {
  ocean: { background: "#F8FAFC", titleBackground: "#1E3A8A", title: "#1E3A8A", text: "#0F172A", accent: "#2563EB", titleText: "#FFFFFF" },
  classic: { background: "#FFFFFF", titleBackground: "#F1F5F9", title: "#111827", text: "#334155", accent: "#64748B", titleText: "#111827" },
  bright: { background: "#FFFBEB", titleBackground: "#FDE68A", title: "#C2410C", text: "#1F2937", accent: "#F59E0B", titleText: "#7C2D12" },
};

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

/** Один слайд ответа AI → слайд с элементами по шаблону. Пустые тексты не добавляются. */
export function layoutSlide(s: AiSlide, theme: ThemeId): Slide {
  const c = THEME_COLORS[theme];
  const id = `s${s.number}`;
  const base = { id, notes: s.notes, background: c.background };
  const title = (y = 40) => text("title", [60, y, 840, 80], s.title, "title", { fontSize: 34, bold: true, color: c.title });
  const accent: ShapeElement = { id: "accent", type: "shape", x: 60, y: 122, w: 120, h: 6, shape: "rect", fill: c.accent, stroke: null };

  switch (s.layout) {
    case "title":
      return {
        ...base,
        layout: "title",
        background: c.titleBackground,
        elements: [
          { id: "band", type: "shape", x: 0, y: 380, w: SLIDE_W, h: 12, shape: "rect", fill: c.accent, stroke: null },
          text("title", [80, 150, 800, 140], s.title, "title", { fontSize: 44, bold: true, align: "center", color: c.titleText }),
          ...(s.subtitle ? [text("subtitle", [80, 300, 800, 60], s.subtitle, "subtitle", { fontSize: 24, align: "center", color: c.titleText })] : []),
        ],
      };
    case "two_columns": {
      const headings = columnHeadings(s.subtitle);
      const top = headings ? 196 : 150;
      const size = bodyFontSize([...s.left, ...s.right], 300);
      return {
        ...base,
        layout: "two_columns",
        elements: [
          title(),
          accent,
          ...(headings
            ? [
                text("left-head", [60, 146, 400, 44], headings[0], "subtitle", { fontSize: 22, bold: true, color: c.accent }),
                text("right-head", [500, 146, 400, 44], headings[1], "subtitle", { fontSize: 22, bold: true, color: c.accent }),
              ]
            : []),
          text("left", [60, top, 400, 500 - top], s.left.join("\n"), "body", { fontSize: size, bullets: true, color: c.text }),
          text("right", [500, top, 400, 500 - top], s.right.join("\n"), "body", { fontSize: size, bullets: true, color: c.text }),
        ],
      };
    }
    case "quote":
      return {
        ...base,
        layout: "quote",
        elements: [
          ...(s.title ? [title(30)] : []),
          { id: "bar", type: "shape", x: 80, y: 150, w: 8, h: 220, shape: "rect", fill: c.accent, stroke: null },
          text("quote", [110, 140, 770, 240], s.text, "body", { fontSize: 30, italic: true, color: c.text }),
          ...(s.subtitle ? [text("author", [110, 400, 770, 50], `— ${s.subtitle}`, "caption", { fontSize: 20, align: "right", color: c.accent })] : []),
        ],
      };
    default:
      return {
        ...base,
        layout: "bullets",
        elements: [title(), accent, text("body", [60, 150, 840, 350], s.bullets.join("\n"), "body", { fontSize: bodyFontSize(s.bullets, 350), bullets: true, color: c.text })],
      };
  }
}

/** Ответ генератора → презентация в схеме slides-v1. */
export function presentationToDeck(p: PresentationDocument, theme: ThemeId): Deck {
  return { type: "slides", theme, slides: p.slides.map((s) => layoutSlide(s, theme)) };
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
