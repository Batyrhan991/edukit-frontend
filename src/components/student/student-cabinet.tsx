import Link from "next/link";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { LogoutButton } from "@/components/auth/account-actions";
import { StatePanel } from "@/components/state-panel";
import { Button } from "@/components/ui/button";
import { getDictionary } from "@/i18n/dictionaries";
import { getMe } from "@/lib/api/server";
import { fmt } from "@/lib/format";
import { cn } from "@/lib/utils";

const TABS = [
  ["assignments", "/student"],
  ["games", "/student/games"],
  ["character", "/student/character"],
] as const;

/** Каркас кабинета ученика (ADR-0097): приветствие и три вкладки. Учителя уводит в его кабинет, гостя — на вход. */
export async function StudentCabinet({ tab, children }: { tab: (typeof TABS)[number][0]; children: ReactNode }) {
  const { locale, t } = await getDictionary();
  const s = t.student;
  const me = await getMe();
  if (!me.ok) {
    if (me.reason === "unauthorized") redirect(`/${locale}/login?next=/${locale}${TABS.find(([key]) => key === tab)![1]}`);
    return <StatePanel variant="error" title={me.reason === "disabled" ? t.auth.errors.moduleDisabled : t.auth.errors.unavailable} />;
  }
  if (me.data.baseRole !== "Student") redirect(`/${locale}/teacher`);
  return (
    <section className="space-y-8" aria-labelledby="student-title">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-muted-foreground">{s.title}</p>
          <h1 id="student-title" className="text-3xl font-bold tracking-tight">
            {fmt(s.greeting, { name: me.data.firstName })}
          </h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline">
            <Link href={`/${locale}/settings/sessions`}>{s.sessions}</Link>
          </Button>
          <LogoutButton label={s.logout} locale={locale} />
        </div>
      </div>
      <nav aria-label={s.tabsLabel} className="border-b border-border">
        <ul className="flex overflow-x-auto">
          {TABS.map(([key, href]) => (
            <li key={key}>
              <Link
                href={`/${locale}${href}`}
                aria-current={key === tab ? "page" : undefined}
                className={cn(
                  "flex min-h-11 items-center whitespace-nowrap border-b-2 px-4 text-sm font-medium",
                  key === tab ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground",
                )}
              >
                {s.tabs[key]}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      {children}
    </section>
  );
}
