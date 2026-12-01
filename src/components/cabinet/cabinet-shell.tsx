import { Coins, GraduationCap, Search, Settings } from "lucide-react";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { LocaleLinks, LocaleSwitcher } from "@/components/locale-switcher";
import { ThemeSwitcher } from "@/components/theme-switcher";
import { intlLocale, type Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { getCredits, getMe, getSystemInfo } from "@/lib/api/server";
import { creditPercent, initials, type CabinetSection } from "@/lib/cabinet-nav";
import { fmt, formatDate } from "@/lib/format";
import { MobileMenu } from "./mobile-menu";
import { SidebarLinks, SidebarNav } from "./sidebar-nav";

type Props = { locale: Locale; t: Dictionary };

/**
 * Каркас кабинета учителя (ADR-0061): слева меню разделов, сверху — поиск по документам, язык, тема и аккаунт.
 * Пока каркас на странице, общая шапка и подвал сайта скрыты (globals.css, data-cabinet-shell).
 * Показываются только готовые разделы и настоящие данные; права проверяет API.
 */
export function CabinetShell({ locale, t, children }: Props & { children: ReactNode }) {
  return (
    <div data-cabinet-shell className="flex flex-1 bg-background">
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col overflow-y-auto border-r border-border bg-card lg:flex">
        <SidebarContent locale={locale} t={t} />
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar locale={locale} t={t} />
        <div className="flex flex-1 flex-col">{children}</div>
      </div>
    </div>
  );
}

function Logo({ locale }: { locale: Locale }) {
  return (
    <Link href={`/${locale}/teacher`} className="flex min-h-11 items-center gap-2 text-xl font-bold tracking-tight text-foreground">
      <span aria-hidden className="flex size-8 items-center justify-center bg-primary text-primary-foreground">
        <GraduationCap className="size-5" />
      </span>
      <span>
        Edu<span className="text-primary">Kit</span>
      </span>
    </Link>
  );
}

function SidebarContent({ locale, t, mobile = false }: Props & { mobile?: boolean }) {
  const s = t.shell;
  const labels: Record<CabinetSection, string> = {
    home: s.nav.home,
    tools: s.nav.tools,
    documents: s.nav.documents,
    presentations: s.nav.presentations,
    library: s.nav.library,
    billing: s.nav.billing,
    admin: s.nav.admin,
  };
  return (
    <div className="flex min-h-full flex-col gap-6 px-4 py-5">
      <Logo locale={locale} />
      <Suspense fallback={<div className="h-16" aria-hidden />}>
        <UserBlock t={t} />
      </Suspense>
      <Suspense fallback={<SidebarLinks locale={locale} labels={labels} label={s.nav.sections} isAdmin={false} />}>
        <Nav locale={locale} t={t} labels={labels} />
      </Suspense>
      <div className="mt-auto space-y-3">
        <Suspense fallback={null}>
          <CreditsCard locale={locale} t={t} />
        </Suspense>
        <Link
          href={`/${locale}/settings/security`}
          className="flex min-h-11 items-center gap-3 px-3 text-sm font-medium text-muted-foreground transition-colors duration-150 hover:bg-muted hover:text-foreground"
        >
          <Settings aria-hidden className="size-5" />
          {s.nav.settings}
        </Link>
        {/* На узком экране язык и тема — здесь: в верхней панели для них нет места. */}
        {mobile ? (
          <div className="flex flex-wrap gap-2 px-3 sm:hidden">
            <Suspense fallback={<LocaleLinks current={locale} label={t.nav.language} pathname={`/${locale}`} />}>
              <LocaleSwitcher current={locale} label={t.nav.language} />
            </Suspense>
            <ThemeSwitcher labels={{ theme: t.nav.theme, light: t.nav.themeLight, dark: t.nav.themeDark, system: t.nav.themeSystem }} />
          </div>
        ) : null}
      </div>
    </div>
  );
}

async function Nav({ locale, t, labels }: Props & { labels: Record<CabinetSection, string> }) {
  const [me, info] = await Promise.all([getMe(), getSystemInfo()]);
  return (
    <SidebarNav
      locale={locale}
      labels={labels}
      label={t.shell.nav.sections}
      isAdmin={me.ok && me.data.baseRole === "PlatformAdmin"}
      billing={info.ok && info.data.features.billing === true}
    />
  );
}

async function UserBlock({ t }: { t: Dictionary }) {
  const me = await getMe();
  if (!me.ok) return null;
  const role = (t.shell.roles as Record<string, string>)[me.data.baseRole] ?? me.data.baseRole;
  return (
    <div className="flex items-center gap-3 border border-border p-3">
      <span aria-hidden className="flex size-10 shrink-0 items-center justify-center bg-secondary text-sm font-semibold text-secondary-foreground">
        {initials(me.data.firstName, me.data.lastName)}
      </span>
      <span className="min-w-0">
        <span className="block truncate text-sm font-semibold">
          {me.data.firstName} {me.data.lastName}
        </span>
        <span className="block text-xs text-muted-foreground">{role}</span>
      </span>
    </div>
  );
}

/** Остаток AI-кредитов из API; пока нет оплаты, значения тестовые — так и подписано. */
async function CreditsCard({ locale, t }: Props) {
  const credits = await getCredits();
  if (!credits.ok) return null;
  const s = t.shell;
  const balance = Number(credits.data.balance);
  const grant = Number(credits.data.monthlyGrant);
  return (
    <div className="space-y-2 bg-primary p-4 text-primary-foreground" data-testid="credits-card">
      <p className="flex items-center gap-2 text-sm font-semibold">
        <Coins aria-hidden className="size-4" />
        {s.credits}
      </p>
      <p className="text-2xl font-bold">{fmt(s.creditsBalance, { n: balance.toLocaleString(intlLocale[locale]) })}</p>
      <div className="h-1.5 bg-primary-foreground/30" aria-hidden>
        <div className="h-full bg-primary-foreground" style={{ width: `${creditPercent(balance, grant)}%` }} />
      </div>
      <p className="text-xs">{fmt(s.creditsRenew, { date: formatDate(credits.data.cycleEnd, intlLocale[locale]) })}</p>
      {credits.data.testValues ? <p className="text-xs opacity-90">{s.creditsTest}</p> : null}
    </div>
  );
}

function TopBar({ locale, t }: Props) {
  const s = t.shell;
  return (
    <div className="sticky top-0 z-30 border-b border-border bg-background">
      <div className="flex items-center gap-3 px-4 py-2 sm:px-6">
        <Suspense fallback={<span className="size-11 lg:hidden" aria-hidden />}>
          <MobileMenu openLabel={s.nav.menu} closeLabel={s.nav.closeMenu}>
            <SidebarContent locale={locale} t={t} mobile />
          </MobileMenu>
        </Suspense>
        <div className="lg:hidden">
          <Logo locale={locale} />
        </div>
        <form role="search" action={`/${locale}/teacher/documents`} className="hidden max-w-md flex-1 md:flex">
          <label className="flex h-10 flex-1 items-center gap-2 border border-input bg-card px-3 focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50">
            <Search aria-hidden className="size-4 shrink-0 text-muted-foreground" />
            <span className="sr-only">{s.nav.searchLabel}</span>
            <input type="search" name="q" maxLength={200} placeholder={s.nav.searchPlaceholder} className="h-full min-w-0 flex-1 bg-transparent text-sm outline-none" />
          </label>
          <button type="submit" className="sr-only focus:not-sr-only focus:px-3">
            {s.nav.search}
          </button>
        </form>
        <div className="ml-auto flex items-center gap-2">
          <div className="hidden sm:block">
            <Suspense fallback={<LocaleLinks current={locale} label={t.nav.language} pathname={`/${locale}`} />}>
              <LocaleSwitcher current={locale} label={t.nav.language} />
            </Suspense>
          </div>
          <div className="hidden sm:block">
            <ThemeSwitcher labels={{ theme: t.nav.theme, light: t.nav.themeLight, dark: t.nav.themeDark, system: t.nav.themeSystem }} />
          </div>
          <Suspense fallback={<span className="size-10" aria-hidden />}>
            <AccountAvatar locale={locale} t={t} />
          </Suspense>
        </div>
      </div>
    </div>
  );
}

async function AccountAvatar({ locale, t }: Props) {
  const me = await getMe();
  if (!me.ok) return null;
  return (
    <Link
      href={`/${locale}/settings/security`}
      title={t.shell.dash.account}
      className="flex size-10 items-center justify-center bg-secondary text-sm font-semibold text-secondary-foreground hover:bg-primary hover:text-primary-foreground"
    >
      <span aria-hidden>{initials(me.data.firstName, me.data.lastName)}</span>
      <span className="sr-only">{`${t.shell.dash.account}: ${me.data.firstName} ${me.data.lastName}`}</span>
    </Link>
  );
}
