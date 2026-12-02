"use client";

import { ImagePlus, LoaderCircle, Search, Sparkles, X } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { StatePanel } from "@/components/state-panel";
import { Button } from "@/components/ui/button";
import type { Dictionary } from "@/i18n/dictionaries";
import { api, readProblem } from "@/lib/api/browser";

type T = Dictionary["presentation"]["images"];

export type PickedImage = { id: string; credit: string; width: number; height: number };

type Item = { id: string; title: string; creator: string; license: string; credit: string; width: number; height: number; source: string };
type Page = { items: Item[]; page: number; hasMore: boolean };
type ErrorKey = keyof T["errors"];
/** Ошибки рисования показываются под формой «Нарисовать AI», остальные — под поиском. */
const AI_ERRORS = new Set<ErrorKey>(["promptLength", "personal", "noCredits", "budget", "aiUnavailable"]);

/**
 * Поиск картинок с открытой лицензией (Openverse, ADR-0059). Миниатюры идут через сервер EduKit; выбор сохраняет
 * картинку у учителя (сервер скачивает и проверяет её) и возвращает id и подпись автора и лицензии.
 * Окно — встроенный <dialog>: фокус остаётся внутри, Esc закрывает.
 */
export function ImagePicker({ t, open, initialQuery, onClose, onPick }: { t: T; open: boolean; initialQuery: string; onClose: () => void; onPick: (image: PickedImage) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState(initialQuery);
  const [items, setItems] = useState<Item[]>([]);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [importing, setImporting] = useState<string | null>(null);
  const [error, setError] = useState<ErrorKey | null>(null);
  const [prompt, setPrompt] = useState("");
  const [drawing, setDrawing] = useState(false);

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (open && !d.open) {
      setQuery(initialQuery);
      setItems([]);
      setPage(0);
      setHasMore(false);
      setError(null);
      setPrompt("");
      d.showModal();
    } else if (!open && d.open) {
      d.close();
    }
  }, [open, initialQuery]);

  async function load(next: number, append: boolean) {
    const q = query.trim();
    if (!q) {
      setError("required");
      return;
    }

    setLoading(true);
    setError(null);
    const response = await api("GET", `/images/search?q=${encodeURIComponent(q.slice(0, 100))}&page=${next}`);
    setLoading(false);
    if (!response.ok) {
      setError(response.status === 429 ? "tooMany" : "unavailable");
      return;
    }

    const data = (await response.json()) as Page;
    setItems((current) => (append ? [...current, ...data.items] : data.items));
    setPage(data.page);
    setHasMore(data.hasMore);
  }

  function search(e: FormEvent) {
    e.preventDefault();
    void load(1, false);
  }

  async function pick(item: Item) {
    setImporting(item.id);
    setError(null);
    const response = await api("POST", "/images", { externalId: item.id });
    setImporting(null);
    if (!response.ok) {
      setError(response.status === 409 ? "limit" : response.status === 422 ? "unsupported" : response.status === 429 ? "tooMany" : "importFailed");
      return;
    }

    const saved = (await response.json()) as PickedImage;
    onPick({ id: saved.id, credit: saved.credit, width: saved.width, height: saved.height });
  }

  /** «Нарисовать AI» (ADR-0068): сервер рисует картинку, проверяет её и сохраняет как свою; 2 кредита, при сбое не списываются. */
  async function draw(e: FormEvent) {
    e.preventDefault();
    const text = prompt.trim();
    if (text.length < 3) {
      setError("promptLength");
      return;
    }

    setDrawing(true);
    setError(null);
    const response = await api("POST", "/images/generate", { prompt: text });
    setDrawing(false);
    if (response.ok) {
      const saved = (await response.json()) as PickedImage;
      onPick({ id: saved.id, credit: saved.credit, width: saved.width, height: saved.height });
      return;
    }

    const problem = await readProblem(response);
    const field = problem.errors?.prompt?.[0];
    setError(
      field === "personal_data"
        ? "personal"
        : field
          ? "promptLength"
          : problem.code === "credits.insufficient"
            ? "noCredits"
            : problem.code === "ai.budget_exceeded"
              ? "budget"
              : problem.code === "image.ai_unavailable"
                ? "aiUnavailable"
                : response.status === 409
                  ? "limit"
                  : response.status === 429
                    ? "tooMany"
                    : "importFailed",
    );
  }

  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      aria-labelledby="image-picker-title"
      className="m-auto max-h-[90vh] w-[min(56rem,calc(100vw-2rem))] overflow-hidden border border-border bg-background p-0 text-foreground backdrop:bg-black/50"
      data-testid="image-picker"
    >
      <div className="flex items-center justify-between gap-2 border-b border-border p-3">
        <h2 id="image-picker-title" className="text-lg font-semibold">
          {t.title}
        </h2>
        <Button variant="ghost" size="icon" onClick={onClose} aria-label={t.close}>
          <X aria-hidden />
        </Button>
      </div>
      <div className="space-y-3 overflow-y-auto p-3" style={{ maxHeight: "calc(90vh - 3.5rem)" }}>
        <p className="text-sm text-muted-foreground">{t.hint}</p>
        <form onSubmit={search} className="flex gap-2" role="search">
          <label className="sr-only" htmlFor="image-query">
            {t.query}
          </label>
          <input
            id="image-query"
            name="q"
            value={query}
            maxLength={100}
            onChange={(e) => setQuery(e.target.value)}
            className="h-10 min-w-0 flex-1 rounded-sm border border-input bg-transparent px-2.5 outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
            placeholder={t.query}
          />
          <Button type="submit" className="h-10" disabled={loading}>
            {loading ? <LoaderCircle aria-hidden className="animate-spin motion-reduce:animate-none" /> : <Search aria-hidden />}
            {t.search}
          </Button>
        </form>
        {error && !AI_ERRORS.has(error) ? <StatePanel variant="error" title={t.errors[error]} /> : null}
        {page > 0 && items.length === 0 && !loading ? <StatePanel variant="offline" title={t.empty} /> : null}
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4" aria-busy={loading}>
          {items.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                onClick={() => void pick(item)}
                disabled={importing !== null}
                className="group block w-full border border-border text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-60"
                data-testid="image-result"
              >
                <span className="relative block aspect-[4/3] bg-muted">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={`/api/v1/images/search/${encodeURIComponent(item.id)}/thumbnail`}
                    alt={item.title || item.credit}
                    loading="lazy"
                    className="h-full w-full object-cover"
                    // Миниатюры у источника иногда нет — показываем ровную заглушку вместо значка «битой» картинки.
                    onError={(e) => {
                      e.currentTarget.style.visibility = "hidden";
                    }}
                  />
                  {importing === item.id ? (
                    <span className="absolute inset-0 flex items-center justify-center bg-black/40 text-white">
                      <LoaderCircle aria-hidden className="size-6 animate-spin motion-reduce:animate-none" />
                      <span className="sr-only">{t.importing}</span>
                    </span>
                  ) : (
                    <span className="absolute inset-0 hidden items-center justify-center bg-black/30 text-white group-hover:flex group-focus-visible:flex">
                      <ImagePlus aria-hidden className="size-6" />
                    </span>
                  )}
                </span>
                <span className="block truncate px-1.5 py-1 text-xs" title={item.credit}>
                  {item.credit}
                </span>
              </button>
            </li>
          ))}
        </ul>
        {hasMore ? (
          <Button variant="outline" onClick={() => void load(page + 1, true)} disabled={loading} className="w-full">
            {t.more}
          </Button>
        ) : null}
        <p className="text-xs text-muted-foreground">{t.licenses}</p>
        <form onSubmit={draw} className="space-y-2 border-t border-border pt-3" data-testid="image-ai">
          <h3 className="flex items-center gap-2 font-semibold">
            <Sparkles aria-hidden className="size-4" />
            {t.aiTitle}
          </h3>
          <p className="text-sm text-muted-foreground">{t.aiHint}</p>
          <label className="sr-only" htmlFor="image-ai-prompt">
            {t.aiPrompt}
          </label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              id="image-ai-prompt"
              name="prompt"
              value={prompt}
              maxLength={300}
              onChange={(e) => setPrompt(e.target.value)}
              className="h-10 min-w-0 flex-1 rounded-sm border border-input bg-transparent px-2.5 outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
              placeholder={t.aiPrompt}
            />
            <Button type="submit" variant="secondary" className="h-10" disabled={drawing || importing !== null}>
              {drawing ? <LoaderCircle aria-hidden className="animate-spin motion-reduce:animate-none" /> : <Sparkles aria-hidden />}
              {drawing ? t.aiDrawing : t.aiSubmit}
            </Button>
          </div>
          {error && AI_ERRORS.has(error) ? <StatePanel variant="error" title={t.errors[error]} /> : null}
        </form>
      </div>
    </dialog>
  );
}
