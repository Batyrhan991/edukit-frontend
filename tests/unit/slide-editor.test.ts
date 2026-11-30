import { describe, expect, it } from "vitest";
import {
  addImage,
  addShape,
  addSlide,
  addText,
  applyTheme,
  clampBox,
  commit,
  duplicateSlide,
  freshId,
  historyOf,
  MAX_ELEMENTS,
  MAX_SLIDES,
  moveSlide,
  palette,
  redo,
  removeElement,
  removeSlide,
  reorderElement,
  setNotes,
  undo,
  updateElement,
} from "@/lib/slide-editor";
import { fitImage, SLIDE_H, SLIDE_W, THEME_COLORS, type Deck, type ImageElement, type TextElement } from "@/lib/slides";

const deck = (): Deck => ({
  type: "slides",
  theme: "ocean",
  slides: [
    {
      id: "s1",
      layout: "title",
      background: THEME_COLORS.ocean.titleBackground,
      notes: "",
      elements: [{ id: "title", type: "text", x: 80, y: 150, w: 800, h: 140, text: "Тема", role: "title", fontSize: 44, color: THEME_COLORS.ocean.titleText }],
    },
    { id: "s2", layout: "bullets", background: THEME_COLORS.ocean.background, elements: [] },
  ],
});

const insideCanvas = (d: Deck) =>
  d.slides.every((s) => s.elements.every((e) => e.x >= 0 && e.y >= 0 && e.x + e.w <= SLIDE_W && e.y + e.h <= SLIDE_H && e.w > 0 && e.h > 0));

describe("slide editor", () => {
  it("creates ids that are not taken", () => {
    expect(freshId("s", ["s-1", "s-2"])).toBe("s-3");
    expect(freshId("text", [])).toBe("text-1");
  });

  it("keeps elements inside the canvas", () => {
    const e: TextElement = { id: "t", type: "text", x: 900, y: -20, w: 300, h: 5, text: "", role: "body" };
    expect(clampBox(e)).toMatchObject({ x: 660, y: 0, w: 300, h: 10 });
    expect(clampBox({ ...e, w: 5000, h: 5000 })).toMatchObject({ x: 0, y: 0, w: SLIDE_W, h: SLIDE_H });
  });

  it("adds, duplicates, moves and removes slides", () => {
    let d = addSlide(deck(), "s1", "two_columns", { title: "Новый слайд", body: "Текст" });
    expect(d.slides.map((s) => s.layout)).toEqual(["title", "two_columns", "bullets"]);
    expect(new Set(d.slides.map((s) => s.id)).size).toBe(3);
    expect(insideCanvas(d)).toBe(true);
    d = duplicateSlide(d, "s1");
    expect(d.slides[1].elements[0]).toEqual(d.slides[0].elements[0]);
    expect(d.slides[1].id).not.toBe("s1");
    d = moveSlide(d, "s2", -1);
    expect(d.slides.at(-2)?.id).toBe("s2");
    expect(moveSlide(d, d.slides[0].id, -1)).toBe(d); // первый выше не поднимается
    const one = removeSlide(removeSlide(deck(), "s2"), "s1");
    expect(one.slides).toHaveLength(1); // последний слайд не удаляется
  });

  it("does not exceed the slide and element limits", () => {
    let d = deck();
    while (d.slides.length < MAX_SLIDES) d = addSlide(d, null, "bullets", { title: "T", body: "B" });
    expect(addSlide(d, null, "bullets", { title: "T", body: "B" })).toBe(d);
    expect(duplicateSlide(d, "s1")).toBe(d);
    let e = deck();
    for (let i = 0; i < MAX_ELEMENTS; i++) e = addShape(e, "s2", "rect").deck;
    expect(addText(e, "s2", "Ещё").id).toBeNull();
  });

  it("updates elements within the server rules", () => {
    let d = updateElement(deck(), "s1", "title", { text: "x".repeat(3000), fontSize: 500, x: 2000 });
    const t = d.slides[0].elements[0] as TextElement;
    expect(t.text).toHaveLength(2000);
    expect(t.fontSize).toBe(96);
    expect(t.x + t.w).toBeLessThanOrEqual(SLIDE_W);
    d = updateElement(d, "s1", "title", { fontSize: 2 } as Partial<TextElement>);
    expect((d.slides[0].elements[0] as TextElement).fontSize).toBe(8);
    expect(setNotes(d, "s1", "y".repeat(4000)).slides[0].notes).toHaveLength(3000);
  });

  it("adds, reorders and removes elements", () => {
    const a = addText(deck(), "s1", "Новый текст");
    expect(a.id).toBe("text-1");
    const b = addShape(a.deck, "s1", "ellipse");
    expect(b.deck.slides[0].elements.map((e) => e.id)).toEqual(["title", "text-1", "ellipse-1"]);
    const back = reorderElement(b.deck, "s1", "ellipse-1", false);
    expect(back.slides[0].elements[0].id).toBe("ellipse-1");
    const front = reorderElement(back, "s1", "ellipse-1", true);
    expect(front.slides[0].elements.at(-1)?.id).toBe("ellipse-1");
    expect(removeElement(front, "s1", "text-1").slides[0].elements.map((e) => e.id)).toEqual(["title", "ellipse-1"]);
    expect(insideCanvas(front)).toBe(true);
  });

  it("switches the theme and keeps colours the teacher chose", () => {
    const custom = updateElement(addText(deck(), "s1", "Своё").deck, "s1", "text-1", { color: "#B91C1C" });
    const bright = applyTheme(custom, "bright");
    expect(bright.theme).toBe("bright");
    expect(bright.slides[0].background).toBe(THEME_COLORS.bright.titleBackground);
    expect((bright.slides[0].elements[0] as TextElement).color).toBe(THEME_COLORS.bright.titleText);
    expect((bright.slides[0].elements[1] as TextElement).color).toBe("#B91C1C");
    expect(bright.slides[1].background).toBe(THEME_COLORS.bright.background);
    expect(palette("bright")).toContain(THEME_COLORS.bright.accent.toUpperCase());
  });

  it("recolours by meaning even when one theme colour has two roles", () => {
    // В Ocean Blue заголовок и фон титульного слайда одного цвета: заголовок обычного слайда должен стать заголовком.
    const d = updateElement(addText(deck(), "s2", "Заголовок").deck, "s2", "text-1", { color: THEME_COLORS.ocean.title });
    const band = addShape(d, "s1", "rect").deck;
    const bright = applyTheme(band, "bright");
    expect((bright.slides[1].elements[0] as TextElement).color).toBe(THEME_COLORS.bright.title);
    expect(bright.slides[0].background).toBe(THEME_COLORS.bright.titleBackground);
    const shape = bright.slides[0].elements.find((e) => e.type === "shape");
    expect(shape?.type === "shape" && shape.fill).toBe(THEME_COLORS.bright.accent);
    // Туда и обратно — те же цвета.
    expect(applyTheme(bright, "ocean")).toEqual(band);
  });

  it("theme colours differ where they must be told apart", () => {
    for (const c of Object.values(THEME_COLORS)) {
      expect(c.titleBackground).not.toBe(c.accent); // полоса на титульном слайде видна
      expect(c.titleBackground).not.toBe(c.titleText);
      expect(c.background).not.toBe(c.text);
    }
    expect(palette("bright").every((c) => /^#[0-9A-F]{6}$/.test(c))).toBe(true);
  });

  it("undoes and redoes changes", () => {
    let h = historyOf(deck());
    const changed = setNotes(h.present, "s1", "Заметка");
    h = commit(h, changed);
    expect(h.present.slides[0].notes).toBe("Заметка");
    h = undo(h);
    expect(h.present.slides[0].notes).toBe("");
    h = redo(h);
    expect(h.present.slides[0].notes).toBe("Заметка");
    expect(undo(historyOf(deck())).past).toHaveLength(0);
    let long = historyOf(deck());
    for (let i = 0; i < 60; i++) long = commit(long, setNotes(long.present, "s1", String(i)));
    expect(long.past).toHaveLength(50);
  });

  it("inserts an image with its credit, centred and inside the canvas", () => {
    const wide = addImage(deck(), "s2", { id: "11111111-1111-1111-1111-111111111111", credit: "Автор · CC BY 4.0 · Flickr", width: 1600, height: 900 });
    const image = wide.deck.slides[1].elements.find((e) => e.id === wide.id) as ImageElement;
    expect(image).toMatchObject({ type: "image", imageId: "11111111-1111-1111-1111-111111111111", credit: "Автор · CC BY 4.0 · Flickr", w: 480 });
    expect(image.x + image.w / 2).toBeCloseTo(SLIDE_W / 2, 0);
    expect(insideCanvas(wide.deck)).toBe(true);
    const tall = addImage(deck(), "s2", { id: "22222222-2222-2222-2222-222222222222", credit: "c", width: 600, height: 1800 });
    const t = tall.deck.slides[1].elements[0] as ImageElement;
    expect(t.h).toBeLessThanOrEqual(360);
    expect(t.w).toBeLessThan(200);
  });

  it("keeps images on theme change and limits distinct images", () => {
    const r = addImage(deck(), "s1", { id: "33333333-3333-3333-3333-333333333333", credit: "c", width: 4, height: 3 });
    const themed = applyTheme(r.deck, "bright");
    expect(themed.slides[0].elements.find((e) => e.type === "image")).toEqual(r.deck.slides[0].elements.find((e) => e.type === "image"));
    let d = deck();
    for (let i = 0; i < 100; i++) d = addImage(d, `s${(i % 2) + 1}`, { id: `id-${i}`, credit: "c", width: 4, height: 3 }).deck;
    expect(addImage(d, "s1", { id: "one-more", credit: "c", width: 4, height: 3 }).id).toBeNull(); // 101-я разная — нельзя
  });

  it("fits pictures inside their frame like the exports do", () => {
    expect(fitImage({ x: 100, y: 100, w: 400, h: 300 }, 1600, 900)).toEqual({ x: 100, y: 137.5, w: 400, h: 225 });
    expect(fitImage({ x: 100, y: 100, w: 400, h: 300 }, 200, 300)).toEqual({ x: 200, y: 100, w: 200, h: 300 });
  });
});
