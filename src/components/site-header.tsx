import Link from "next/link";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { Suspense } from "react";
import { hasSessionCookie } from "@/lib/api/server";
import { LocaleLinks, LocaleSwitcher } from "./locale-switcher";
import { ThemeSwitcher } from "./theme-switcher";

/** Шапка публичных страниц по макету Figma (ADR-0064): логотип, разделы главной, язык, тема, вход. */
export function SiteHeader({ locale, t }: { locale: Locale; t: Dictionary }) {
  const links = [
    [t.nav.features, "#features"],
    [t.nav.demo, "#demo"],
    [t.nav.pricing, "#pricing"],
    [t.nav.contacts, "#contacts"],
  ] as const;

  return (
    <header className="site-chrome border-b border-border bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-8 gap-y-2 px-4 py-3 sm:px-6">
        {/* Текстовый логотип (ТЗ §5) */}
        <Link href={`/${locale}`} className="text-xl font-bold tracking-tight text-foreground">
          EduKit
        </Link>
        <nav aria-label={t.nav.main} className="order-3 w-full md:order-none md:w-auto">
          <ul className="flex gap-6 overflow-x-auto text-sm [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {links.map(([label, hash]) => (
              <li key={hash}>
                <Link className="inline-flex min-h-9 items-center text-muted-foreground transition-colors hover:text-foreground" href={`/${locale}${hash}`}>
                  {label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
          <Suspense fallback={<LocaleLinks current={locale} label={t.nav.language} pathname={`/${locale}`} />}>
            <LocaleSwitcher current={locale} label={t.nav.language} />
          </Suspense>
          <ThemeSwitcher labels={{ theme: t.nav.theme, light: t.nav.themeLight, dark: t.nav.themeDark, system: t.nav.themeSystem }} />
          {/* Пока читается cookie — пустое место той же высоты, чтобы «Войти» не мелькало у вошедшего. */}
          <Suspense fallback={<span className="h-9 w-20" aria-hidden />}>
            <AccountLink locale={locale} t={t} />
          </Suspense>
        </div>
      </div>
    </header>
  );
}

const accountLinkClass =
  "flex h-9 items-center border border-foreground/80 px-4 text-sm font-semibold text-foreground transition-colors hover:border-primary hover:text-primary";

/** «Войти» для гостя, «Мой кабинет» после входа. Устаревшая сессия: кабинет сам отправит на вход. */
async function AccountLink({ locale, t }: { locale: Locale; t: Dictionary }) {
  const signedIn = await hasSessionCookie();
  return signedIn ? (
    <Link href={`/${locale}/teacher`} className={accountLinkClass}>
      {t.nav.cabinet}
    </Link>
  ) : (
    <Link href={`/${locale}/login`} className={accountLinkClass}>
      {t.nav.signIn}
    </Link>
  );
}
