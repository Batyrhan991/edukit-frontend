import { CabinetShell } from "@/components/cabinet/cabinet-shell";
import { getDictionary } from "@/i18n/dictionaries";

/**
 * Кабинет учителя: каркас с боковым меню и верхней панелью (ADR-0061, ADR-0064). AI-помощник — отдельная страница
 * «AI-чат» в меню (ADR-0065), а не всплывающая панель.
 */
export default async function TeacherLayout({ children }: LayoutProps<"/[locale]/teacher">) {
  const { locale, t } = await getDictionary();
  return (
    <CabinetShell locale={locale} t={t}>
      {children}
    </CabinetShell>
  );
}
