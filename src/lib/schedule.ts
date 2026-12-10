/** Расписание (ADR-0086): заготовки и сетка недели. Правила проверяет сервер; здесь — только удобство. */

export type PeriodKind = "quarters" | "trimesters" | "semesters";
export type PeriodDraft = { name: string; startsOn: string; endsOn: string };
export type BellDraft = { shift: number; number: number; startsAt: string; endsAt: string };

export const DAYS = [1, 2, 3, 4, 5, 6] as const;
export const MAX_LESSONS = 10;

const iso = (y: number, m: number, d: number) => `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;

/** Учебный год, начинающийся 1 сентября `year`: обычные даты; директор их поправит. */
export function periodPreset(kind: PeriodKind, year: number, name: (n: number) => string): PeriodDraft[] {
  const next = year + 1;
  const febEnd = new Date(Date.UTC(next, 2, 0)).getUTCDate();
  const ranges: [string, string][] =
    kind === "quarters"
      ? [[iso(year, 9, 1), iso(year, 10, 26)], [iso(year, 11, 3), iso(year, 12, 28)], [iso(next, 1, 8), iso(next, 3, 18)], [iso(next, 3, 30), iso(next, 5, 25)]]
      : kind === "trimesters"
        ? [[iso(year, 9, 1), iso(year, 11, 30)], [iso(year, 12, 1), iso(next, 2, febEnd)], [iso(next, 3, 1), iso(next, 5, 25)]]
        : [[iso(year, 9, 1), iso(year, 12, 28)], [iso(next, 1, 8), iso(next, 5, 25)]];
  return ranges.map(([startsOn, endsOn], i) => ({ name: name(i + 1), startsOn, endsOn }));
}

/** Учебный год сейчас: с сентября — текущий, до сентября — прошлый. */
export function schoolYear(now: Date): number {
  return now.getMonth() >= 8 ? now.getFullYear() : now.getFullYear() - 1;
}

const minutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const clock = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

/** "08:00:00" → "08:00". */
export const hhmm = (t: string) => t.slice(0, 5);

/** Следующий урок смены: перемена 10 минут, урок 45; первый — 08:00 (1 смена) или 13:30 (2 смена). */
export function nextBell(bells: readonly BellDraft[], shift: number): BellDraft {
  const own = bells.filter((b) => b.shift === shift);
  const last = own.at(-1);
  const start = last ? minutes(last.endsAt) + 10 : shift === 1 ? 8 * 60 : 13 * 60 + 30;
  return { shift, number: own.length + 1, startsAt: clock(start), endsAt: clock(start + 45) };
}

/** Уроки одной смены по номерам, без дыр: номер = место в списке. */
export function renumber(bells: readonly BellDraft[]): BellDraft[] {
  return [1, 2].flatMap((shift) => bells.filter((b) => b.shift === shift).map((b, i) => ({ ...b, number: i + 1 })));
}

/** Урок в ячейке «день × номер». */
export function lessonAt<L extends { day: number | string; number: number | string }>(lessons: readonly L[], day: number, number: number): L[] {
  return lessons.filter((l) => Number(l.day) === day && Number(l.number) === number);
}
