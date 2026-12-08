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
