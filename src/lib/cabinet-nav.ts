/** Разделы бокового меню кабинета учителя. Порядок — как в меню. */
export const CABINET_SECTIONS = ["home", "tools", "chat", "documents", "presentations", "games", "library", "assignments", "billing", "admin"] as const;
export type CabinetSection = (typeof CABINET_SECTIONS)[number];

/** Страницы генераторов (кроме презентаций — у них свой пункт меню). */
export const GENERATOR_ROUTES = ["ksp", "sor", "ktp", "test", "worksheet", "homework", "lecture", "lab", "methodical", "tickets"] as const;

/** Адрес раздела без языка: `/${locale}${cabinetHref(section)}`. */
export function cabinetHref(section: CabinetSection): string {
  switch (section) {
    case "home":
      return "/teacher";
    case "tools":
      return "/teacher/tools";
    case "chat":
      return "/teacher/chat";
    case "documents":
      return "/teacher/documents";
    case "presentations":
      return "/teacher/presentation";
    case "games":
      return "/teacher/games";
    case "library":
      return "/teacher/library";
    case "assignments":
      return "/teacher/assignments";
    case "billing":
      return "/teacher/billing";
    case "admin":
      return "/admin";
  }
}

/** Какой пункт меню подсветить для адреса страницы (`/ru/teacher/ksp` → tools). Неизвестный адрес — ничего. */
export function activeSection(pathname: string | null | undefined): CabinetSection | null {
  if (!pathname) return null;
  const parts = pathname.split(/[?#]/)[0].split("/").filter(Boolean).slice(1); // без языка
  if (parts[0] === "admin") return "admin";
  if (parts[0] !== "teacher") return null;
  const page = parts[1];
  if (page === undefined) return "home";
  if (page === "tools") return "tools";
  if (page === "chat") return "chat";
  if (page === "documents") return "documents";
  if (page === "presentation") return "presentations";
  if (page === "games") return "games";
  if (page === "library") return "library";
  if (page === "assignments") return "assignments";
  if (page === "billing") return "billing";
  if ((GENERATOR_ROUTES as readonly string[]).includes(page)) return "tools";
  return null;
}

/** Буквы для квадратной «аватарки»: первые буквы имени и фамилии. */
export function initials(firstName: string, lastName: string): string {
  return `${firstName.trim().charAt(0)}${lastName.trim().charAt(0)}`.toUpperCase() || "?";
}

/** Доля потраченных/оставшихся кредитов для полосы: 0–100, без деления на ноль. */
export function creditPercent(balance: number, grant: number): number {
  if (!Number.isFinite(balance) || !Number.isFinite(grant) || grant <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((balance / grant) * 100)));
}
