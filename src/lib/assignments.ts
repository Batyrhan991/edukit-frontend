/** Задания (ADR-0089): виды работ и перевод срока между полем формы и API. Время на сайте — Астана (UTC+5, см. format.ts). */

export const ASSIGNMENT_KINDS = ["homework", "classwork", "practical", "lab", "quiz", "sor", "soch"] as const;
/** Черновик AI (ADR-0093) для формы оценки. При низкой уверенности или без результата — null: баллы учитель ставит сам. */
export function aiSuggestion(check: { parts: { points: number | string }[]; comment: string; confidence: string } | null | undefined): { points: number[]; comment: string } | null {
  if (!check || check.confidence === "low") return null;
  return { points: check.parts.map((p) => Number(p.points)), comment: check.comment };
}

export const MAX_SCORE = 100;
export const MAX_CRITERIA = 20;
export const MAX_FILES = 5;
export const MAX_FILE_BYTES = 10 * 1024 * 1024;

const OFFSET_MS = 5 * 60 * 60 * 1000;

/** Значение поля `datetime-local` (время Астаны) → ISO для API; пусто — без срока. */
export function dueToIso(value: string): string | null {
  if (!value) return null;
  const date = new Date(`${value}:00+05:00`);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

/** ISO из API → значение поля `datetime-local` по времени Астаны. */
export function dueToInput(iso: string | null | undefined): string {
  if (!iso) return "";
  return new Date(new Date(iso).getTime() + OFFSET_MS).toISOString().slice(0, 16);
}

/** Размер файла для людей: «1,5 МБ», «12 КБ». */
export function fileSize(bytes: number, locale: string): string {
  const mb = bytes / (1024 * 1024);
  const unit = locale === "en" ? ["KB", "MB"] : ["КБ", "МБ"];
  const n = new Intl.NumberFormat(locale === "en" ? "en-US" : "ru-RU", { maximumFractionDigits: 1 });
  return mb >= 1 ? `${n.format(mb)} ${unit[1]}` : `${n.format(Math.max(1, Math.round(bytes / 1024)))} ${unit[0]}`;
}

/** Код задания для глаз: «ABCD-EFGH». Сервер принимает и с дефисом, и без. */
export function displayCode(code: string): string {
  return code.length === 8 ? `${code.slice(0, 4)}-${code.slice(4)}` : code;
}
