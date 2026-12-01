import { MessageSquare } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ToolGrid } from "@/components/cabinet/ai-tools";
import { LoadingPanel, StatePanel } from "@/components/state-panel";
import { Button } from "@/components/ui/button";
import { getDictionary } from "@/i18n/dictionaries";
import { getMe, getSystemInfo } from "@/lib/api/server";

/** Отдельная страница AI-инструментов (раньше — блок на главной кабинета): все генераторы и переход в AI-чат. */
export default async function ToolsPage() {
  const { t } = await getDictionary();
  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:py-8">
      <Suspense fallback={<LoadingPanel label={t.states.loading} />}>
        <Tools />
      </Suspense>
    </div>
  );
}

async function Tools() {
  const { locale, t } = await getDictionary();
  const p = t.shell.toolsPage;
  const [me, info] = await Promise.all([getMe(), getSystemInfo()]);
  if (!me.ok) {
    if (me.reason === "unauthorized") redirect(`/${locale}/login?next=/${locale}/teacher/tools`);
    return <StatePanel variant="error" title={t.auth.errors.unavailable} />;
  }

  const chat = info.ok && info.data.features["ai.chat"] === true && me.data.baseRole !== "Student";
  return (
    <section aria-labelledby="tools-title" className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 id="tools-title" className="text-2xl font-bold tracking-tight sm:text-3xl">
            {p.title}
          </h1>
          <p className="mt-1 max-w-prose text-muted-foreground">{p.intro}</p>
        </div>
        {chat ? (
          <Button asChild size="lg">
            <Link href={`/${locale}/teacher/chat`}>
              <MessageSquare aria-hidden />
              {p.openChat}
            </Link>
          </Button>
        ) : null}
      </div>
      <ToolGrid locale={locale} t={t} />
    </section>
  );
}
