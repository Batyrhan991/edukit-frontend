/** Учреждения (ADR-0083): правила, которые сайт показывает заранее; окончательно всё проверяет сервер. */

export const DEPUTY_PERMISSIONS = ["invite_staff", "manage_classes", "assign_homeroom", "view_grades"] as const;
export type DeputyPermission = (typeof DEPUTY_PERMISSIONS)[number];

export type OrgRole = "director" | "deputy" | "teacher";

type Member = { role: string; permissions: readonly string[] };

/** Видит ли сотрудник раздел «Сотрудники»: директор и завуч. */
export function canSeeStaff(m: Member): boolean {
  return m.role === "director" || m.role === "deputy";
}

/** Может ли приглашать (и убирать) учителей: директор или завуч с галочкой «приглашать». */
export function canInviteTeachers(m: Member): boolean {
  return m.role === "director" || (m.role === "deputy" && m.permissions.includes("invite_staff"));
}

/** Код приглашения в виде «XXXXX-XXXXX»: регистр, пробелы и дефисы не важны; без 0/O и 1/I. */
export function normalizeInviteCode(value: string): string {
  const raw = value.toUpperCase().replace(/[^A-Z0-9]/g, "");
  return raw.length === 10 ? `${raw.slice(0, 5)}-${raw.slice(5)}` : raw;
}

export function isInviteCode(value: string): boolean {
  return /^[A-HJ-NP-Z2-9]{5}-[A-HJ-NP-Z2-9]{5}$/.test(normalizeInviteCode(value));
}

/** БИН: 12 цифр с контрольной цифрой — та же проверка, что на сервере (Bin.IsValid). */
export function isValidBin(value: string): boolean {
  if (!/^\d{12}$/.test(value)) return false;
  const d = [...value].map(Number);
  const sum = (first: number) => d.slice(0, 11).reduce((s, x, i) => s + x * (((first - 1 + i) % 11) + 1), 0) % 11;
  let check = sum(1);
  if (check === 10) check = sum(3);
  return check !== 10 && check === d[11];
}

/** Ссылка-приглашение: страница «Моя школа» с уже вписанным кодом. */
export function inviteLink(origin: string, locale: string, code: string): string {
  return `${origin}/${locale}/teacher/school?code=${encodeURIComponent(code)}`;
}

/** Создаёт, переименовывает, архивирует классы и переводит учеников: директор или завуч с галочкой «классы» (ADR-0084). */
export function canManageClasses(m: Member): boolean {
  return m.role === "director" || (m.role === "deputy" && m.permissions.includes("manage_classes"));
}

/** Назначает классного руководителя: директор или завуч с галочкой «руководители». */
export function canAssignHomeroom(m: Member): boolean {
  return m.role === "director" || (m.role === "deputy" && m.permissions.includes("assign_homeroom"));
}

/** Ссылка для ученика: страница вступления в класс с уже вписанным кодом. */
export function classJoinLink(origin: string, locale: string, code: string): string {
  return `${origin}/${locale}/join?code=${encodeURIComponent(code)}`;
}

/** Логин ученика — то же правило, что на сервере (StudentLogin): 3–32 знака a–z, 0–9, «.», «_», «-», первый — буква или цифра. */
export function normalizeStudentLogin(value: string): string {
  return value.trim().toLowerCase();
}

export function isStudentLogin(value: string): boolean {
  return /^[a-z0-9][a-z0-9._-]{2,31}$/.test(normalizeStudentLogin(value));
}

/** Параллель для показа: 0 — «Предшкола» (подпись из словаря), иначе номер. */
export function gradeName(t: { gradeZero: string }, grade: number): string {
  return grade === 0 ? t.gradeZero : String(grade);
}

/**
 * Ячейка CSV для Excel: в кавычках; текст, который Excel принял бы за формулу (= + - @ и управляющие знаки в начале),
 * получает апостроф — имена из чужого файла не должны выполняться при открытии таблицы с кодами.
 */
export function csvCell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
}

/** Таблица CSV для Excel: BOM (иначе кириллица ломается), разделитель «;», переводы строк CRLF. */
export function toCsv(rows: readonly (readonly string[])[]): string {
  return `\uFEFF${rows.map((r) => r.map(csvCell).join(";")).join("\r\n")}\r\n`;
}
