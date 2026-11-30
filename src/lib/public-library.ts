import type { Dictionary } from "@/i18n/dictionaries";

/** Виды документов, как на сервере (DocumentKinds); у каждого — подпись из словаря «Моих документов». */
export const DOCUMENT_KINDS = ["ksp", "sor", "ktp", "test", "worksheet", "homework", "lecture", "lab", "methodical", "tickets", "presentation", "text"] as const;
export type DocumentKind = (typeof DOCUMENT_KINDS)[number];

type Labels = Dictionary["documents"]["library"];

const KEY: Record<DocumentKind, keyof Labels> = {
  ksp: "kindKsp",
  sor: "kindSor",
  ktp: "kindKtp",
  test: "kindTest",
  worksheet: "kindWorksheet",
  homework: "kindHomework",
  lecture: "kindLecture",
  lab: "kindLab",
  methodical: "kindMethodical",
  tickets: "kindTickets",
  presentation: "kindPresentation",
  text: "kindText",
};

export function isDocumentKind(value: string | undefined | null): value is DocumentKind {
  return !!value && (DOCUMENT_KINDS as readonly string[]).includes(value);
}

/** Подпись вида документа на языке интерфейса; неизвестный вид — «Текст». */
export function kindName(kind: string, l: Labels): string {
  return String(l[isDocumentKind(kind) ? KEY[kind] : "kindText"]);
}

export const PUBLIC_PAGE_SIZE = 20;

/** Параметры каталога из адреса: q до 200 символов, вид из списка, страница 1–1000. */
export function parsePublicQuery(params: Record<string, string | string[] | undefined>): { q: string; kind?: DocumentKind; page: number } {
  const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const q = (first(params.q) ?? "").trim().slice(0, 200);
  const kindValue = first(params.kind);
  const page = Number.parseInt(first(params.page) ?? "1", 10);
  return { q, kind: isDocumentKind(kindValue) ? kindValue : undefined, page: Number.isFinite(page) && page >= 1 && page <= 1000 ? page : 1 };
}

/** Адрес картинки презентации из библиотеки: через материал (картинки автора напрямую недоступны). */
export const libraryImageSrc = (itemId: string) => (imageId: string) => `/api/v1/library/${encodeURIComponent(itemId)}/images/${encodeURIComponent(imageId)}`;
