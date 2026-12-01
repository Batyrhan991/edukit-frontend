import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ChatWorkspace } from "@/components/chat/chat-panel";
import { LoadingPanel, StatePanel } from "@/components/state-panel";
import { getDictionary } from "@/i18n/dictionaries";
import { getMe, getSystemInfo } from "@/lib/api/server";

/** Отдельная страница AI-чата (ADR-0065). Модуль ai.chat выключен или вошёл ученик — понятное сообщение; права проверяет API. */
export default async function ChatPage() {
  const { t } = await getDictionary();
  return (
    <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col px-4 py-6 sm:px-6 lg:py-8">
      <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{t.chat.title}</h1>
      <p className="mt-1 max-w-prose text-muted-foreground">{t.chat.pageIntro}</p>
      <div className="mt-6 flex flex-1 flex-col">
        <Suspense fallback={<LoadingPanel label={t.states.loading} />}>
          <Chat />
        </Suspense>
      </div>
    </div>
  );
}

async function Chat() {
  const { locale, t } = await getDictionary();
  const [me, info] = await Promise.all([getMe(), getSystemInfo()]);
  if (!me.ok) {
    if (me.reason === "unauthorized") redirect(`/${locale}/login?next=/${locale}/teacher/chat`);
    return <StatePanel variant="error" title={t.auth.errors.unavailable} />;
  }

  if (me.data.baseRole === "Student") return <StatePanel variant="forbidden" title={t.states.forbiddenTitle} />;
  if (!info.ok || info.data.features["ai.chat"] !== true) return <StatePanel variant="offline" title={t.chat.errors.disabled} />;
  return <ChatWorkspace t={t.chat} locale={locale} />;
}
