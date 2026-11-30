"use client";

import {
  ArrowDown,
  ArrowUp,
  BringToFront,
  Circle,
  Copy,
  Download,
  ImagePlus,
  Plus,
  Redo2,
  SendToBack,
  Square,
  Trash2,
  Type,
  Undo2,
} from "lucide-react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { Field, TextInput } from "@/components/auth/form-parts";
import { PublishButton } from "@/components/library/publish-button";
import { StatePanel } from "@/components/state-panel";
import { Button } from "@/components/ui/button";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { api, type DocumentData } from "@/lib/api/browser";
import { fmt } from "@/lib/format";
import {
  addImage,
  addShape,
  addSlide,
  addText,
  applyTheme,
  commit,
  duplicateSlide,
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
  type History,
} from "@/lib/slide-editor";
import { isDeck, THEMES, type Deck, type TextElement, type ThemeId } from "@/lib/slides";
import { ImagePicker } from "./image-picker";
import { SlideView } from "./slide-view";

// Konva рисует в canvas и нужен только в браузере.
const SlideCanvas = dynamic(() => import("./slide-canvas").then((m) => m.SlideCanvas), { ssr: false });

type TP = Dictionary["presentation"];
type TD = Dictionary["documents"];
type SaveState = "saved" | "dirty" | "saving";
type ErrorKey = keyof TD["errors"];
const LAYOUTS = ["bullets", "two_columns", "quote", "title"] as const;
const fieldClass =
  "w-full min-w-0 rounded-sm border border-input bg-transparent px-2.5 py-2 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30";

/** Заголовок слайда — запрос по умолчанию для поиска картинки. */
function slideTitle(elements: Deck["slides"][number]["elements"]): string {
  const title = elements.find((e): e is TextElement => e.type === "text" && e.role === "title");
  return title ? title.text.replace(/\s+/g, " ").trim().slice(0, 100) : "";
}

/** Поле ввода в фокусе — горячие клавиши редактора не перехватывают ввод текста. */
function typingInField(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));
}

/** Редактор презентации (часть 4.2): слайды, холст Konva, свойства, заметки; сохранение по версии, как у документов. */
export function PresentationEditor({ t, td, tpub, locale, initial }: { t: TP; td: TD; tpub: Dictionary["publish"]; locale: Locale; initial: DocumentData }) {
  const te = t.editor;
  const router = useRouter();
  const [history, setHistory] = useState<History>(() => historyOf(initial.content as Deck));
  const deck = history.present;
  const [slideId, setSlideId] = useState(deck.slides[0]?.id ?? "");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [title, setTitle] = useState(initial.title);
  const [version, setVersion] = useState(Number(initial.version));
  const [state, setState] = useState<SaveState>("saved");
  const [error, setError] = useState<ErrorKey | null>(null);
  const [conflict, setConflict] = useState<DocumentData | null>(null);
  const [width, setWidth] = useState(0);
  const [picker, setPicker] = useState(false);
  const holder = useRef<HTMLDivElement>(null);

  const slide = deck.slides.find((s) => s.id === slideId) ?? deck.slides[0];
  const slideIndex = deck.slides.indexOf(slide);
  const selected = slide?.elements.find((e) => e.id === selectedId) ?? null;

  const apply = useCallback((next: Deck) => {
    setHistory((h) => commit(h, next));
    setState("dirty");
  }, []);

  // Ширина холста — по ширине колонки; при изменении окна холст масштабируется.
  useEffect(() => {
    const el = holder.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.floor(entry.contentRect.width)));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const save = useCallback(
    async (baseVersion: number) => {
      setState("saving");
      setError(null);
      const response = await api("PUT", `/documents/${initial.id}`, { title: title.trim() || initial.title, content: deck, version: baseVersion });
      if (response.ok) {
        const saved = (await response.json()) as DocumentData;
        setVersion(Number(saved.version));
        setConflict(null);
        setState("saved");
        return;
      }

      setState("dirty");
      if (response.status === 409) setConflict((await response.json()) as DocumentData);
      else setError(response.status === 400 ? "invalid" : response.status === 404 ? "notFound" : "unknown");
    },
    [deck, initial.id, initial.title, title],
  );

  // Ctrl+S — сохранить, Ctrl+Z / Ctrl+Y — отменить и повторить, Delete — удалить выбранный элемент; предупреждение при уходе.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === "s") {
        e.preventDefault();
        void save(version);
        return;
      }

      if (typingInField(e.target)) return;
      if (mod && e.key.toLowerCase() === "z") {
        e.preventDefault();
        setHistory((h) => (e.shiftKey ? redo(h) : undo(h)));
        setState("dirty");
      } else if (mod && e.key.toLowerCase() === "y") {
        e.preventDefault();
        setHistory(redo);
        setState("dirty");
      } else if ((e.key === "Delete" || e.key === "Backspace") && selectedId && slide) {
        e.preventDefault();
        apply(removeElement(deck, slide.id, selectedId));
        setSelectedId(null);
      }
    };
    const onLeave = (e: BeforeUnloadEvent) => {
      if (state !== "saved") e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("beforeunload", onLeave);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("beforeunload", onLeave);
    };
  }, [apply, deck, save, selectedId, slide, state, version]);

  /** Стрелки сдвигают выбранный элемент на 5 точек (с Shift — на 20), когда холст в фокусе. */
  function nudge(e: ReactKeyboardEvent) {
    if (!selected || !slide) return;
    const step = e.shiftKey ? 20 : 5;
    const delta = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
    if (!delta) return;
    e.preventDefault();
    apply(updateElement(deck, slide.id, selected.id, { x: selected.x + delta[0], y: selected.y + delta[1] }));
  }

  function loadServer() {
    if (!conflict || !isDeck(conflict.content)) return;
    setHistory(historyOf(conflict.content));
    setSlideId(conflict.content.slides[0]?.id ?? "");
    setSelectedId(null);
    setTitle(conflict.title);
    setVersion(Number(conflict.version));
    setConflict(null);
    setState("saved");
  }

  async function remove() {
    if (!window.confirm(td.deleteConfirm)) return;
    const response = await api("DELETE", `/documents/${initial.id}`);
    if (response.ok || response.status === 404) {
      router.replace(`/${locale}/teacher/documents`);
      router.refresh();
    } else {
      setError("unknown");
    }
  }

  const colors = useMemo(() => palette(deck.theme), [deck.theme]);
  if (!slide) return null;
  const update = (patch: Partial<TextElement>) => selected && apply(updateElement(deck, slide.id, selected.id, patch));
  const elementName = (id: string) => {
    const e = slide.elements.find((x) => x.id === id);
    if (!e) return id;
    if (e.type === "shape") return e.shape === "ellipse" ? te.ellipse : te.rect;
    if (e.type === "image") return `${t.images.element}: ${e.credit.slice(0, 30)}`;
    return `${te.roles[e.role]}: ${e.text.split("\n")[0].slice(0, 30) || "…"}`;
  };

  return (
    <div className="space-y-4" data-testid="presentation-editor">
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-64 flex-1">
          <Field label={td.titleLabel}>
            {(a) => (
              <TextInput
                {...a}
                name="title"
                maxLength={200}
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  setState("dirty");
                }}
              />
            )}
          </Field>
        </div>
        <Field label={te.theme}>
          {(a) => (
            <select {...a} name="theme" className={`${fieldClass} h-10 py-0`} value={deck.theme} onChange={(e) => apply(applyTheme(deck, e.target.value as ThemeId))}>
              {THEMES.map((k) => (
                <option key={k} value={k}>
                  {t.themes[k]}
                </option>
              ))}
            </select>
          )}
        </Field>
        <p role="status" className="pb-2 text-sm text-muted-foreground" data-testid="save-state">
          {state === "saving" ? td.saving : state === "dirty" ? td.unsaved : td.saved}
        </p>
        <Button onClick={() => save(version)} disabled={state === "saving"}>
          {td.save}
        </Button>
        <Button variant="outline" size="icon" onClick={() => setHistory(undo)} disabled={history.past.length === 0} aria-label={te.undo} title={te.undo}>
          <Undo2 aria-hidden />
        </Button>
        <Button variant="outline" size="icon" onClick={() => setHistory(redo)} disabled={history.future.length === 0} aria-label={te.redo} title={te.redo}>
          <Redo2 aria-hidden />
        </Button>
        <Button variant="outline" onClick={remove}>
          {td.delete}
        </Button>
      </div>

      {/* Скачивание — сохранённой версии с сервера (ADR-0058); с несохранёнными правками сначала сохранить. */}
      <div className="flex flex-wrap items-center gap-2" data-testid="presentation-downloads">
        {(["pptx", "pdf"] as const).map((format) =>
          state === "saved" ? (
            <Button key={format} asChild variant="secondary">
              <a href={`/api/v1/documents/${initial.id}/export?format=${format}`} download>
                <Download aria-hidden />
                {format === "pptx" ? te.downloadPptx : td.downloadPdf}
              </a>
            </Button>
          ) : (
            <Button key={format} variant="secondary" disabled aria-describedby="slides-download-hint">
              <Download aria-hidden />
              {format === "pptx" ? te.downloadPptx : td.downloadPdf}
            </Button>
          ),
        )}
        {state !== "saved" ? (
          <p id="slides-download-hint" className="text-sm text-muted-foreground">
            {td.saveBeforeDownload}
          </p>
        ) : null}
      </div>

      <PublishButton documentId={initial.id} saved={state === "saved"} locale={locale} t={tpub} />

      {error ? <StatePanel variant="error" title={td.errors[error]} /> : null}
      {conflict ? (
        <StatePanel variant="error" title={td.conflictTitle}>
          <p>{td.conflictText}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button variant="outline" onClick={loadServer}>
              {td.loadServer}
            </Button>
            <Button onClick={() => save(Number(conflict.version))}>{td.overwrite}</Button>
          </div>
        </StatePanel>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-[11rem_minmax(0,1fr)_17rem]">
        {/* Слайды */}
        <nav aria-label={t.thumbnails} className="space-y-2">
          <ol className="flex gap-2 overflow-x-auto lg:max-h-[70vh] lg:flex-col lg:overflow-y-auto">
            {deck.slides.map((s, i) => (
              <li key={s.id} className="w-32 shrink-0 lg:w-full">
                <button
                  type="button"
                  onClick={() => {
                    setSlideId(s.id);
                    setSelectedId(null);
                  }}
                  aria-current={s.id === slide.id ? "true" : undefined}
                  aria-label={fmt(t.slideLabel, { n: String(i + 1), total: String(deck.slides.length) })}
                  className={`block w-full outline-none focus-visible:ring-3 focus-visible:ring-ring/50 ${s.id === slide.id ? "ring-2 ring-primary" : ""}`}
                  data-testid="editor-thumbnail"
                >
                  <SlideView slide={s} />
                </button>
              </li>
            ))}
          </ol>
          <div className="flex flex-wrap gap-1">
            <Button variant="outline" size="icon" onClick={() => apply(moveSlide(deck, slide.id, -1))} disabled={slideIndex === 0} aria-label={te.moveUp} title={te.moveUp}>
              <ArrowUp aria-hidden />
            </Button>
            <Button
              variant="outline"
              size="icon"
              onClick={() => apply(moveSlide(deck, slide.id, 1))}
              disabled={slideIndex === deck.slides.length - 1}
              aria-label={te.moveDown}
              title={te.moveDown}
            >
              <ArrowDown aria-hidden />
            </Button>
            <Button
              variant="outline"
              size="icon"
              onClick={() => {
                const next = duplicateSlide(deck, slide.id);
                apply(next);
                setSlideId(next.slides[slideIndex + 1]?.id ?? slide.id);
              }}
              disabled={deck.slides.length >= MAX_SLIDES}
              aria-label={te.duplicate}
              title={te.duplicate}
            >
              <Copy aria-hidden />
            </Button>
            <Button
              variant="outline"
              size="icon"
              onClick={() => {
                const next = removeSlide(deck, slide.id);
                apply(next);
                setSlideId(next.slides[Math.max(0, slideIndex - 1)]?.id ?? "");
                setSelectedId(null);
              }}
              disabled={deck.slides.length <= 1}
              aria-label={te.deleteSlide}
              title={te.deleteSlide}
            >
              <Trash2 aria-hidden />
            </Button>
          </div>
          <Field label={te.addSlide}>
            {(a) => (
              <select
                {...a}
                name="addSlide"
                className={`${fieldClass} h-10 py-0`}
                value=""
                disabled={deck.slides.length >= MAX_SLIDES}
                onChange={(e) => {
                  const layout = e.target.value as (typeof LAYOUTS)[number];
                  if (!layout) return;
                  const next = addSlide(deck, slide.id, layout, { title: te.newTitle, body: te.newText });
                  apply(next);
                  setSlideId(next.slides[slideIndex + 1]?.id ?? slide.id);
                  setSelectedId(null);
                }}
              >
                <option value="">{te.chooseLayout}</option>
                {LAYOUTS.map((l) => (
                  <option key={l} value={l}>
                    {te.layouts[l]}
                  </option>
                ))}
              </select>
            )}
          </Field>
        </nav>

        {/* Холст и заметки */}
        <div className="min-w-0 space-y-3">
          <div className="flex flex-wrap gap-2">
            <Button
              variant="secondary"
              onClick={() => {
                const r = addText(deck, slide.id, te.newText);
                if (r.id) {
                  apply(r.deck);
                  setSelectedId(r.id);
                }
              }}
              disabled={slide.elements.length >= MAX_ELEMENTS}
            >
              <Type aria-hidden />
              {te.addText}
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                const r = addShape(deck, slide.id, "rect");
                if (r.id) {
                  apply(r.deck);
                  setSelectedId(r.id);
                }
              }}
              disabled={slide.elements.length >= MAX_ELEMENTS}
            >
              <Square aria-hidden />
              {te.rect}
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                const r = addShape(deck, slide.id, "ellipse");
                if (r.id) {
                  apply(r.deck);
                  setSelectedId(r.id);
                }
              }}
              disabled={slide.elements.length >= MAX_ELEMENTS}
            >
              <Circle aria-hidden />
              {te.ellipse}
            </Button>
            <Button variant="secondary" onClick={() => setPicker(true)} disabled={slide.elements.length >= MAX_ELEMENTS}>
              <ImagePlus aria-hidden />
              {t.images.add}
            </Button>
          </div>
          <ImagePicker
            t={t.images}
            open={picker}
            initialQuery={slideTitle(slide.elements)}
            onClose={() => setPicker(false)}
            onPick={(image) => {
              const r = addImage(deck, slide.id, image);
              setPicker(false);
              if (r.id) {
                apply(r.deck);
                setSelectedId(r.id);
              }
            }}
          />
          <div
            ref={holder}
            tabIndex={0}
            onKeyDown={nudge}
            className="w-full border border-border outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
            aria-label={te.canvasHint}
            data-testid="slide-canvas"
          >
            {width > 0 ? (
              <SlideCanvas
                slide={slide}
                width={width}
                selectedId={selectedId}
                onSelect={setSelectedId}
                onChange={(id, box) => apply(updateElement(deck, slide.id, id, box))}
                label={fmt(t.slideLabel, { n: String(slideIndex + 1), total: String(deck.slides.length) })}
              />
            ) : (
              <div className="aspect-video w-full" />
            )}
          </div>
          <p className="text-sm text-muted-foreground">{te.canvasHint}</p>
          <Field label={t.speakerNotes}>
            {(a) => (
              <textarea
                {...a}
                name="notes"
                rows={3}
                maxLength={3000}
                className={fieldClass}
                value={slide.notes ?? ""}
                onChange={(e) => apply(setNotes(deck, slide.id, e.target.value))}
              />
            )}
          </Field>
        </div>

        {/* Элементы и свойства */}
        <aside className="space-y-4" aria-label={te.properties}>
          <section className="space-y-2">
            <h2 className="text-sm font-semibold">{te.elements}</h2>
            <ul className="space-y-1" data-testid="element-list">
              {[...slide.elements].reverse().map((e) => (
                <li key={e.id}>
                  <button
                    type="button"
                    onClick={() => setSelectedId(e.id)}
                    aria-pressed={e.id === selectedId}
                    className={`w-full truncate border px-2 py-1 text-left text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50 ${e.id === selectedId ? "border-primary bg-primary/10" : "border-border"}`}
                  >
                    {elementName(e.id)}
                  </button>
                </li>
              ))}
            </ul>
          </section>

          {selected ? (
            <section className="space-y-3 border border-border bg-card p-3" data-testid="element-properties">
              {selected.type === "text" ? (
                <>
                  <Field label={te.text}>
                    {(a) => (
                      <textarea
                        {...a}
                        name="elementText"
                        rows={selected.bullets ? 6 : 3}
                        maxLength={2000}
                        className={fieldClass}
                        value={selected.text}
                        onChange={(e) => update({ text: e.target.value })}
                      />
                    )}
                  </Field>
                  {selected.bullets ? <p className="text-xs text-muted-foreground">{te.bulletsHint}</p> : null}
                  <Field label={te.fontSize}>
                    {(a) => (
                      <TextInput
                        {...a}
                        name="fontSize"
                        type="number"
                        min={8}
                        max={96}
                        value={String(selected.fontSize ?? 20)}
                        onChange={(e) => {
                          const n = Number(e.target.value);
                          if (Number.isFinite(n) && n > 0) update({ fontSize: n });
                        }}
                      />
                    )}
                  </Field>
                  <div className="flex flex-wrap gap-1" role="group" aria-label={te.style}>
                    <Button variant={selected.bold ? "default" : "outline"} size="sm" aria-pressed={!!selected.bold} onClick={() => update({ bold: !selected.bold })}>
                      {te.bold}
                    </Button>
                    <Button variant={selected.italic ? "default" : "outline"} size="sm" aria-pressed={!!selected.italic} onClick={() => update({ italic: !selected.italic })}>
                      {te.italic}
                    </Button>
                    <Button variant={selected.bullets ? "default" : "outline"} size="sm" aria-pressed={!!selected.bullets} onClick={() => update({ bullets: !selected.bullets })}>
                      {te.bullets}
                    </Button>
                  </div>
                  <div className="flex flex-wrap gap-1" role="group" aria-label={te.align}>
                    {(["left", "center", "right"] as const).map((al) => (
                      <Button key={al} variant={(selected.align ?? "left") === al ? "default" : "outline"} size="sm" aria-pressed={(selected.align ?? "left") === al} onClick={() => update({ align: al })}>
                        {te.aligns[al]}
                      </Button>
                    ))}
                  </div>
                </>
              ) : null}
              {selected.type === "image" ? (
                <div className="space-y-1 text-sm" data-testid="image-credit">
                  <p className="font-medium">{t.images.credit}</p>
                  <p>{selected.credit}</p>
                  <p className="text-xs text-muted-foreground">{t.images.creditHint}</p>
                </div>
              ) : (
              <div role="group" aria-label={selected.type === "text" ? te.color : te.fill} className="space-y-1">
                <p className="text-sm">{selected.type === "text" ? te.color : te.fill}</p>
                <div className="flex flex-wrap gap-1">
                  {colors.map((c) => {
                    const active = (selected.type === "text" ? selected.color : selected.fill)?.toUpperCase() === c;
                    return (
                      <button
                        key={c}
                        type="button"
                        aria-label={c}
                        aria-pressed={active}
                        title={c}
                        onClick={() => apply(updateElement(deck, slide.id, selected.id, selected.type === "text" ? { color: c } : { fill: c }))}
                        className={`size-7 border outline-none focus-visible:ring-3 focus-visible:ring-ring/50 ${active ? "border-2 border-primary" : "border-border"}`}
                        style={{ backgroundColor: c }}
                      />
                    );
                  })}
                </div>
              </div>
              )}
              <div className="flex flex-wrap gap-1">
                <Button variant="outline" size="icon" onClick={() => apply(reorderElement(deck, slide.id, selected.id, true))} aria-label={te.toFront} title={te.toFront}>
                  <BringToFront aria-hidden />
                </Button>
                <Button variant="outline" size="icon" onClick={() => apply(reorderElement(deck, slide.id, selected.id, false))} aria-label={te.toBack} title={te.toBack}>
                  <SendToBack aria-hidden />
                </Button>
                <Button
                  variant="outline"
                  onClick={() => {
                    apply(removeElement(deck, slide.id, selected.id));
                    setSelectedId(null);
                  }}
                >
                  <Trash2 aria-hidden />
                  {te.deleteElement}
                </Button>
              </div>
            </section>
          ) : (
            <p className="text-sm text-muted-foreground">{te.selectHint}</p>
          )}

          <Button
            variant="ghost"
            className="w-full"
            onClick={() => {
              const r = addSlide(deck, slide.id, "bullets", { title: te.newTitle, body: te.newText });
              apply(r);
              setSlideId(r.slides[slideIndex + 1]?.id ?? slide.id);
            }}
            disabled={deck.slides.length >= MAX_SLIDES}
          >
            <Plus aria-hidden />
            {te.quickSlide}
          </Button>
        </aside>
      </div>
    </div>
  );
}
