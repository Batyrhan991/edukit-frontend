import Link from "next/link";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";

/** Подвал по макету Figma (ADR-0064): тёмно-синий блок «Контакты», служебные ссылки (язык — в шапке). */
export function SiteFooter({ locale, t }: { locale: Locale; t: Dictionary }) {
  return (
    <footer id="contacts" className="site-chrome relative mt-auto scroll-mt-4 overflow-hidden bg-navy text-navy-foreground">
      {/* Диагональные линии и точки — фактура макета, декор. */}
      <svg aria-hidden className="pointer-events-none absolute right-0 top-0 hidden h-full w-[40%] text-navy-border md:block" viewBox="0 0 400 200" preserveAspectRatio="none" fill="none" stroke="currentColor">
        {[0, 40, 80, 120, 160].map((x) => (
          <line key={x} x1={x + 40} y1="200" x2={x + 240} y2="0" />
        ))}
      </svg>
      <div className="relative mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <div className="flex flex-wrap items-baseline gap-x-16 gap-y-2 border-b border-navy-border pb-6">
          <h2 className="text-2xl font-bold">{t.landing.contactsTitle}</h2>
          <p className="text-sm text-navy-muted">{t.landing.contactsText}</p>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-4 pt-5 text-sm">
          <p className="font-bold">EduKit</p>
          <p className="max-w-prose text-navy-muted">{t.footer.note}</p>
          <ul className="flex flex-wrap gap-x-5 gap-y-1 text-navy-muted">
            <li>
              <Link className="underline-offset-4 hover:text-navy-foreground hover:underline" href={`/${locale}/status`}>
                {t.nav.status}
              </Link>
            </li>
            <li>
              <Link className="underline-offset-4 hover:text-navy-foreground hover:underline" href={`/${locale}/design`}>
                {t.nav.design}
              </Link>
            </li>
          </ul>
        </div>
      </div>
    </footer>
  );
}
