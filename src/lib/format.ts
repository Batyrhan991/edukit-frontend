/** Подстановка значений в строку словаря: fmt("Здравствуйте, {name}!", { name: "Айгерім" }). */
export function fmt(template: string, values: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) => (key in values ? values[key] : match));
}

/**
 * Часовой пояс дат на сайте — время Казахстана (единый UTC+5 с 2024 года). Один и тот же пояс на сервере сайта и в
 * браузере: иначе сервер (UTC) и браузер выводят разный текст, и React сообщает об ошибке гидратации (#418).
 * Пояс учреждения заменит его, когда появятся организации (этап 07).
 */
export const DISPLAY_TIME_ZONE = "Asia/Almaty";

/** Сокращённые названия месяцев на казахском (как «жел.» в «2026 ж. 1 жел., 00:00»). */
const KK_MONTHS = ["қаң.", "ақп.", "нау.", "сәу.", "мам.", "мау.", "шіл.", "там.", "қыр.", "қаз.", "қар.", "жел."];

/**
 * Дата и время в локали пользователя по времени Казахстана. Казахский формат собирается здесь, а не берётся из Intl:
 * данные для kk есть не во всех браузерах (Chromium без них пишет «2026 M12 1»), а сервер сайта пишет иначе, и React
 * сообщает об ошибке гидратации. Числа берутся из Intl в одной локали — они одинаковы везде.
 */
export function formatDateTime(iso: string, locale: string): string {
  const date = new Date(iso);
  if (locale.toLowerCase().startsWith("kk")) {
    const parts = Object.fromEntries(
      new Intl.DateTimeFormat("en-GB", { year: "numeric", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: DISPLAY_TIME_ZONE })
        .formatToParts(date)
        .map((p) => [p.type, p.value]),
    );
    return `${parts.year} ж. ${Number(parts.day)} ${KK_MONTHS[Number(parts.month) - 1]}, ${parts.hour}:${parts.minute}`;
  }

  return new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short", timeZone: DISPLAY_TIME_ZONE }).format(date);
}

/** Только дата (без времени) по времени Казахстана; казахский формат — как в formatDateTime. */
export function formatDate(iso: string, locale: string): string {
  const date = new Date(iso);
  if (locale.toLowerCase().startsWith("kk")) {
    const parts = Object.fromEntries(
      new Intl.DateTimeFormat("en-GB", { year: "numeric", month: "numeric", day: "numeric", timeZone: DISPLAY_TIME_ZONE })
        .formatToParts(date)
        .map((p) => [p.type, p.value]),
    );
    return `${parts.year} ж. ${Number(parts.day)} ${KK_MONTHS[Number(parts.month) - 1]}`;
  }

  return new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: DISPLAY_TIME_ZONE }).format(date);
}
