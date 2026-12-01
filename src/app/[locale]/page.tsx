import { BookOpen, ClipboardCheck, Gamepad2, type LucideIcon } from "lucide-react";
import Link from "next/link";
import type { CSSProperties } from "react";
import { Suspense } from "react";
import { HeroArt } from "@/components/landing/hero-art";
import { Reveal } from "@/components/landing/reveal";
import { formatKzt } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";
import { hasSessionCookie } from "@/lib/api/server";
import { cn } from "@/lib/utils";

const plans = [
  { key: "free", price: 0 },
  { key: "pro", price: 1990 },
  { key: "premium", price: 3990 },
] as const;

const tools: { key: "ksp" | "assess" | "games"; Icon: LucideIcon; ready: boolean; art: "sheet" | "tray" | "planes" }[] = [
  { key: "ksp", Icon: BookOpen, ready: true, art: "sheet" },
  { key: "assess", Icon: ClipboardCheck, ready: false, art: "tray" },
  { key: "games", Icon: Gamepad2, ready: false, art: "planes" },
];

/** Публичная главная по макету Figma (ADR-0064): первый экран, путь «тема → урок», инструменты, тарифы, вопросы. */
export default async function LandingPage() {
  const { locale, t } = await getDictionary();
  const l = t.landing;

  return (
    <>
      <section className="relative overflow-hidden bg-gradient-to-b from-tint/60 to-background">
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 pb-16 pt-10 sm:px-6 md:grid-cols-[1fr_1.05fr] md:pb-24 md:pt-16">
          <div className="space-y-6">
            <h1 className="hero-rise max-w-[14ch] text-4xl font-bold leading-[1.1] tracking-tight [text-wrap:balance] sm:text-5xl lg:text-[3.5rem]">
              {l.title.split("{accent}")[0]}
              <span className="font-serif font-medium italic tracking-normal text-primary">{l.titleAccent}</span>
              {l.title.split("{accent}")[1]}
            </h1>
            <p className="hero-rise max-w-[48ch] text-lg text-muted-foreground" style={{ "--hero-delay": "120ms" } as CSSProperties}>
              {l.subtitle}
            </p>
            <div className="hero-rise flex flex-wrap gap-3" style={{ "--hero-delay": "220ms" } as CSSProperties}>
              <Suspense fallback={<CtaLink href={`/${locale}/register`} primary>{l.ctaPrimary}</CtaLink>}>
                <PrimaryCta locale={locale} start={l.ctaPrimary} cabinet={l.ctaCabinet} />
              </Suspense>
              <CtaLink href={`/${locale}#demo`}>{l.ctaSecondary}</CtaLink>
            </div>
            <p className="hero-rise max-w-[52ch] text-sm text-muted-foreground" style={{ "--hero-delay": "320ms" } as CSSProperties}>
              {l.pilotNote}
            </p>
          </div>
          <HeroArt t={l.art} />
        </div>
      </section>

      <section id="demo" aria-labelledby="demo-title" className="scroll-mt-4 overflow-x-clip bg-tint">
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-16 sm:px-6 md:grid-cols-[0.8fr_1.2fr] md:py-24">
          <Reveal from="left" className="space-y-6">
            <h2 id="demo-title" className="max-w-[14ch] text-3xl font-bold tracking-tight [text-wrap:balance] sm:text-4xl">
              {l.flowTitle}
            </h2>
            <ol className="space-y-4">
              {l.flowSteps.map((step, i) => (
                <li key={step} className="flex items-center gap-3 font-medium">
                  <span aria-hidden className="flex size-7 shrink-0 items-center justify-center bg-primary text-sm font-semibold text-primary-foreground tabular-nums">
                    {i + 1}
                  </span>
                  {step}
                </li>
              ))}
            </ol>
          </Reveal>
          <Reveal from="right" delay={120}>
            <figure>
              <div className="grid grid-cols-[7.5rem_1fr] border border-border bg-card shadow-[0_24px_48px_-28px_rgba(11,33,62,0.45)] sm:grid-cols-[9rem_1fr]">
                <div aria-hidden className="space-y-3 bg-navy p-4 text-sm text-navy-muted">
                  <p className="font-bold text-navy-foreground">{l.flowDemo.app}</p>
                  {l.flowDemo.nav.map((item, i) => (
                    <p key={item} className={i === 0 ? "font-semibold text-navy-foreground" : undefined}>
                      {item}
                    </p>
                  ))}
                </div>
                <div className="min-w-0 p-5">
                  <p className="text-xl font-semibold">{l.flowDemo.title}</p>
                  <p className="text-xs text-muted-foreground">{l.flowDemo.subject}</p>
                  <div aria-hidden className="mt-4 flex gap-1.5 text-xs">
                    {l.flowDemo.tabs.map((tab, i) => (
                      <span key={tab} className={i === 0 ? "bg-navy px-3 py-1.5 font-semibold text-navy-foreground" : "bg-tint px-3 py-1.5 text-secondary-foreground"}>
                        {tab}
                      </span>
                    ))}
                  </div>
                  <dl className="mt-4 divide-y divide-border border-t border-border text-sm">
                    {l.flowDemo.rows.map(([term, text]) => (
                      <div key={term} className="py-2.5">
                        <dt className="font-semibold">{term}</dt>
                        <dd className="text-muted-foreground">{text}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
              </div>
              <figcaption className="mt-3 text-sm text-muted-foreground">{l.flowDemo.caption}</figcaption>
            </figure>
          </Reveal>
        </div>
      </section>

      <section id="features" aria-labelledby="features-title" className="scroll-mt-4 overflow-x-clip">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 md:py-24">
          <Reveal from="left">
            <h2 id="features-title" className="text-3xl font-bold tracking-tight sm:text-4xl">
              {l.toolsTitle}
            </h2>
          </Reveal>
          <ul className="mt-10 grid gap-4 md:grid-cols-3">
            {tools.map(({ key, Icon, ready, art }, i) => (
              <li key={key}>
                <Reveal from={i === 0 ? "left" : i === 2 ? "right" : "bottom"} delay={i * 90} className="h-full">
                  <article className="relative flex h-full flex-col gap-3 border border-border bg-card p-5 transition-colors duration-200 hover:border-primary">
                    <div className="flex items-start justify-between gap-3">
                      <span aria-hidden className="flex size-9 items-center justify-center bg-tint text-primary">
                        <Icon className="size-5" />
                      </span>
                      <LineArt kind={art} />
                    </div>
                    <h3 className="text-lg font-semibold">{l.tools[key].title}</h3>
                    <p className="text-sm text-muted-foreground">{l.tools[key].text}</p>
                    {!ready ? <p className="mt-auto w-fit border border-border px-2 py-0.5 text-xs text-muted-foreground">{l.soon}</p> : null}
                  </article>
                </Reveal>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section id="pricing" aria-labelledby="pricing-title" className="scroll-mt-4 overflow-x-clip bg-tint">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 md:py-24">
          <Reveal from="left">
            <h2 id="pricing-title" className="text-3xl font-bold tracking-tight sm:text-4xl">
              {l.pricingTitle}
            </h2>
            <p className="mt-3 max-w-prose text-muted-foreground">{l.pricingNote}</p>
          </Reveal>
          <ul className="mt-10 grid gap-4 md:grid-cols-3">
            {plans.map((plan, i) => {
              const featured = plan.key === "pro";
              return (
                <li key={plan.key}>
                  <Reveal from={i === 0 ? "left" : i === 2 ? "right" : "bottom"} delay={i * 90} className="h-full">
                    <article className={cn("flex h-full flex-col gap-4 border p-6", featured ? "border-navy-surface bg-navy-surface text-navy-foreground" : "border-border bg-card")}>
                      <h3 className="font-semibold">{l.plans[plan.key].name}</h3>
                      <p className="flex items-baseline justify-between gap-3">
                        <span className="text-4xl font-bold tabular-nums">{formatKzt(plan.price, locale)}</span>
                        <span className={cn("text-sm", featured ? "text-navy-muted" : "text-muted-foreground")}>{plan.price === 0 ? l.free : l.perMonth}</span>
                      </p>
                      <p className={cn("border-t pt-4 text-sm", featured ? "border-navy-border text-navy-muted" : "border-border text-muted-foreground")}>{l.plans[plan.key].text}</p>
                    </article>
                  </Reveal>
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      <section id="faq" aria-labelledby="faq-title" className="scroll-mt-4 overflow-x-clip bg-card">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-16 sm:px-6 md:grid-cols-[0.8fr_1.2fr] md:py-24">
          <Reveal from="left" className="space-y-8">
            <h2 id="faq-title" className="text-3xl font-bold tracking-tight sm:text-4xl">
              {l.faqTitle}
            </h2>
            <StackArt />
          </Reveal>
          <Reveal from="right" delay={120}>
            <dl className="divide-y divide-border border-y border-border">
              {l.faq.map((item) => (
                <div key={item.q} className="py-4">
                  <dt className="font-semibold">{item.q}</dt>
                  <dd className="mt-1 text-muted-foreground">{item.a}</dd>
                </div>
              ))}
            </dl>
          </Reveal>
        </div>
      </section>
    </>
  );
}

function CtaLink({ href, primary = false, children }: { href: string; primary?: boolean; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className={cn(
        "inline-flex min-h-11 items-center justify-center border px-5 text-sm font-semibold transition-colors duration-200",
        primary ? "border-primary bg-primary text-primary-foreground hover:bg-primary/90" : "border-foreground/70 bg-card text-foreground hover:border-primary hover:text-primary",
      )}
    >
      {children}
    </Link>
  );
}

/** Вошедшему — в кабинет, гостю — к регистрации. */
async function PrimaryCta({ locale, start, cabinet }: { locale: string; start: string; cabinet: string }) {
  const signedIn = await hasSessionCookie();
  return (
    <CtaLink href={signedIn ? `/${locale}/teacher` : `/${locale}/register`} primary>
      {signedIn ? cabinet : start}
    </CtaLink>
  );
}

/** Тонкие изометрические рисунки в карточках инструментов (декор). */
function LineArt({ kind }: { kind: "sheet" | "tray" | "planes" }) {
  return (
    <svg aria-hidden viewBox="0 0 120 40" className="h-9 w-28 text-primary/45" fill="none" stroke="currentColor" strokeWidth="1.2">
      {kind === "sheet" ? (
        <>
          <polygon points="10,26 52,12 96,22 54,36" />
          <polygon points="54,36 54,30 96,16 96,22" />
          <line x1="40" y1="20" x2="70" y2="27" />
        </>
      ) : kind === "tray" ? (
        <>
          <polygon points="14,22 58,8 106,18 62,32" />
          <polyline points="14,22 14,28 62,38 106,24 106,18" />
          <polyline points="48,20 58,24 76,14" />
        </>
      ) : (
        <>
          <polygon points="8,22 34,12 52,20 26,30" />
          <polygon points="60,20 86,10 108,18 82,28" />
          <line x1="52" y1="20" x2="60" y2="20" strokeDasharray="2 3" />
        </>
      )}
    </svg>
  );
}

function StackArt() {
  return (
    <svg aria-hidden viewBox="0 0 200 110" className="hidden h-28 w-52 text-primary/40 md:block" fill="none" stroke="currentColor" strokeWidth="1.2">
      {[0, 14, 28, 42].map((dy) => (
        <polygon key={dy} points={`20,${40 + dy} 100,${18 + dy} 180,${40 + dy} 100,${62 + dy}`} />
      ))}
      <line x1="100" y1="6" x2="100" y2="14" />
      <line x1="96" y1="10" x2="104" y2="10" />
    </svg>
  );
}
