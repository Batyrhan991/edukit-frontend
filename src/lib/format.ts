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

/** Дата и время в локали пользователя по времени Казахстана. */
export function formatDateTime(iso: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short", timeZone: DISPLAY_TIME_ZONE }).format(new Date(iso));
}
