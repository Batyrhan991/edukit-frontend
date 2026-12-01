import { Suspense } from "react";
import { CabinetShell } from "@/components/cabinet/cabinet-shell";
import { ChatPanel } from "@/components/chat/chat-panel";
import { getDictionary } from "@/i18n/dictionaries";
import { getMe, getSystemInfo } from "@/lib/api/server";

/**
 * Кабинет учителя: каркас с боковым меню и верхней панелью (ADR-0061); на всех страницах справа доступен
 * AI-помощник (ТЗ FR-03, ADR-0045).
 */
export default async function TeacherLayout({ children }: LayoutProps<"/[locale]/teacher">) {
  const { locale, t } = await getDictionary();
  return (
    <CabinetShell locale={locale} t={t}>
      {children}
      <Suspense fallback={null}>
        <ChatDock />
      </Suspense>
    </CabinetShell>
  );
}

/** Кнопка помощника — только если модуль включён и вошёл не ученик. Права всё равно проверяет API. */
async function ChatDock() {
  const { locale, t } = await getDictionary();
  const [info, me] = await Promise.all([getSystemInfo(), getMe()]);
  if (!info.ok || !info.data.features["ai.chat"] || !me.ok || me.data.baseRole === "Student") return null;
  return <ChatPanel t={t.chat} locale={locale} />;
}
