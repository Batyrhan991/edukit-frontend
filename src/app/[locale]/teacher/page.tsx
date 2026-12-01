import {
  ArrowRight,
  BookOpen,
  BookOpenCheck,
  CalendarRange,
  ClipboardCheck,
  ClipboardList,
  Coins,
  FileText,
  FlaskConical,
  FolderOpen,
  Library,
  Lightbulb,
  ListChecks,
  NotebookPen,
  Presentation,
  Share2,
  Sparkles,
  Ticket,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { LogoutButton } from "@/components/auth/account-actions";
import { LoadingPanel, StatePanel } from "@/components/state-panel";
import { Button } from "@/components/ui/button";
import { intlLocale, type Locale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { getCredits, getMe, listDocuments, myLibraryItems } from "@/lib/api/server";
import { fmt, formatDateTime } from "@/lib/format";
import { kindName } from "@/lib/public-library";
import { cn } from "@/lib/utils";

export default async function TeacherPage() {
  const { t } = await getDictionary();
  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:py-8">
      <Suspense fallback={<LoadingPanel label={t.states.loading} />}>
        <TeacherHome />
      </Suspense>
    </div>
  );
}

type Props = { locale: Locale; t: Dictionary };

/**
 * Главная кабинета учителя (ADR-0061): приветствие, баннер, сводка из настоящих данных, последние документы,
 * публикации и AI-инструменты. Права проверяет API: без действующей сессии /me отвечает 401 и мы ведём на вход.
 */
async function TeacherHome() {
  const { locale, t } = await getDictionary();
  const me = await getMe();

  if (!me.ok) {
    if (me.reason === "unauthorized") redirect(`/${locale}/login?next=/${locale}/teacher`);
    return <StatePanel variant="error" title={me.reason === "disabled" ? t.auth.errors.moduleDisabled : t.auth.errors.unavailable} />;
  }

  return (
    <section aria-labelledby="cabinet-title" className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-muted-foreground">{t.cabinet.title}</p>
          <h1 id="cabinet-title" className="text-2xl font-bold tracking-tight sm:text-3xl">
            {fmt(t.cabinet.greeting, { name: me.data.firstName })}
          </h1>
        </div>
        <div className="flex flex-wrap gap-2">
          {me.data.baseRole === "PlatformAdmin" ? (
            <Button asChild>
              <Link href={`/${locale}/admin`}>{t.admin.title}</Link>
            </Button>
          ) : null}
          <Button asChild variant="outline">
            <Link href={`/${locale}/settings/security`}>{t.cabinet.securityLink}</Link>
          </Button>
          <Button asChild variant="outline">
            <Link href={`/${locale}/settings/sessions`}>{t.cabinet.sessionsLink}</Link>
          </Button>
          <LogoutButton label={t.cabinet.logout} locale={locale} />
        </div>
      </div>

      <Hero locale={locale} t={t} />

      <Suspense fallback={<div className="h-28 border border-border bg-card" aria-hidden />}>
        <Stats locale={locale} t={t} />
      </Suspense>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <Suspense fallback={<LoadingPanel label={t.states.loading} />}>
            <RecentDocuments locale={locale} t={t} />
          </Suspense>
        </div>
        <Suspense fallback={<LoadingPanel label={t.states.loading} />}>
          <Publications locale={locale} t={t} />
        </Suspense>
      </div>

      <Tools locale={locale} t={t} />

      <Promos locale={locale} t={t} />
    </section>
  );
}

function Hero({ locale, t }: Props) {
  const d = t.shell.dash;
  return (
    <div className="grid overflow-hidden border border-border bg-card md:grid-cols-[3fr_2fr]">
      <div className="space-y-4 p-6 sm:p-8">
        <p className="text-xs font-semibold uppercase tracking-widest text-primary">{d.eyebrow}</p>
        <h2 className="max-w-xl text-3xl font-bold leading-tight tracking-tight sm:text-4xl">
          {d.heroTitle} <span className="text-primary">{d.heroAccent}</span>
        </h2>
        <p className="max-w-prose text-muted-foreground">{d.heroText}</p>
        <Button asChild size="lg" className="h-11">
          <Link href={`/${locale}/teacher#tools`}>
            <Sparkles aria-hidden />
            {d.heroCta}
          </Link>
        </Button>
      </div>
      {/* Вместо фотографии — «тетрадь в клетку» с карточками материалов: декоративно, скрыто от чтения с экрана. */}
      <div aria-hidden className="squared-paper relative hidden min-h-56 border-l border-border md:block">
        <div className="absolute left-[12%] top-[14%] w-[58%] space-y-2 border border-border bg-card p-4">
          <ClipboardList className="size-6 text-primary" />
          <div className="h-2 w-3/4 bg-secondary" />
          <div className="h-2 w-1/2 bg-muted" />
          <div className="h-2 w-2/3 bg-muted" />
        </div>
        <div className="absolute bottom-[12%] right-[10%] w-[52%] space-y-2 border border-primary bg-card p-4">
          <Presentation className="size-6 text-primary" />
          <div className="aspect-video border border-border bg-secondary" />
        </div>
        <div className="absolute bottom-[18%] left-[10%] flex size-12 items-center justify-center bg-primary text-primary-foreground">
          <Sparkles className="size-6" />
        </div>
      </div>
    </div>
  );
}

const count = (value: number | string | undefined, locale: Locale) => (value === undefined ? "—" : Number(value).toLocaleString(intlLocale[locale]));

/** Сводка: только настоящие числа из API; недоступное значение показывается прочерком. */
async function Stats({ locale, t }: Props) {
  const d = t.shell.dash;
  const [documents, presentations, mine, credits] = await Promise.all([
    listDocuments({ limit: 1 }),
    listDocuments({ kind: "presentation", limit: 1 }),
    myLibraryItems(),
    getCredits(),
  ]);
  const cards: { label: string; value: string; Icon: LucideIcon; href: string; accent?: boolean }[] = [
    { label: d.statDocuments, value: count(documents.ok ? documents.data.total : undefined, locale), Icon: FolderOpen, href: `/${locale}/teacher/documents` },
    { label: d.statPresentations, value: count(presentations.ok ? presentations.data.total : undefined, locale), Icon: Presentation, href: `/${locale}/teacher/documents?kind=presentation` },
    { label: d.statPublications, value: count(mine.ok ? mine.data.filter((i) => i.status === "published").length : undefined, locale), Icon: Share2, href: `/${locale}/teacher/library` },
    { label: d.statCredits, value: count(credits.ok ? credits.data.balance : undefined, locale), Icon: Coins, href: `/${locale}/teacher#tools`, accent: true },
  ];
  return (
    <section aria-label={d.stats}>
      <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4" data-testid="cabinet-stats">
        {cards.map(({ label, value, Icon, href, accent }) => (
          <li key={label}>
            <Link
              href={href}
              className={cn(
                "flex h-full items-center gap-4 border p-4 transition-colors duration-150",
                accent ? "border-primary bg-primary text-primary-foreground hover:bg-primary/90" : "border-border bg-card hover:border-primary",
              )}
            >
              <span aria-hidden className={cn("hidden size-11 shrink-0 items-center justify-center sm:flex", accent ? "bg-primary-foreground/15" : "bg-secondary text-primary")}>
                <Icon className="size-5" />
              </span>
              <span className="min-w-0">
                <span className="block text-2xl font-bold tabular-nums">{value}</span>
                <span className={cn("block text-sm", accent ? "text-primary-foreground" : "text-muted-foreground")}>{label}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

function SectionHead({ id, title, href, link }: { id: string; title: string; href: string; link: string }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-2">
      <h2 id={id} className="text-lg font-semibold">
        {title}
      </h2>
      <Link className="inline-flex min-h-11 items-center text-sm text-primary underline-offset-4 hover:underline" href={href}>
        {link}
      </Link>
    </div>
  );
}

/** Пять последних документов с видом и датой. */
async function RecentDocuments({ locale, t }: Props) {
  const documents = await listDocuments({ limit: 5 });
  const l = t.documents.library;
  return (
    <section aria-labelledby="recent-documents" className="space-y-2">
      <SectionHead id="recent-documents" title={l.recentTitle} href={`/${locale}/teacher/documents`} link={l.allDocuments} />
      {!documents.ok ? (
        <StatePanel variant="error" title={t.auth.errors.unavailable} />
      ) : documents.data.items.length === 0 ? (
        <p className="border border-dashed border-border bg-card p-6 text-sm text-muted-foreground">{t.shell.dash.recentEmpty}</p>
      ) : (
        <ul className="divide-y divide-border border border-border bg-card" data-testid="recent-documents">
          {documents.data.items.map((d) => (
            <li key={d.id}>
              <Link href={`/${locale}/teacher/documents/${d.id}`} className="flex min-h-14 items-center gap-3 px-4 py-3 hover:bg-muted focus-visible:bg-muted">
                <span aria-hidden className="flex size-9 shrink-0 items-center justify-center bg-secondary text-primary">
                  {d.kind === "presentation" ? <Presentation className="size-4" /> : <FileText className="size-4" />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{d.title}</span>
                  <span className="block text-sm text-muted-foreground">{fmt(t.documents.updated, { date: formatDateTime(d.updatedAt, intlLocale[locale]) })}</span>
                </span>
                <span className="hidden shrink-0 border border-border px-2 py-0.5 text-xs text-muted-foreground sm:inline">{kindName(d.kind, l)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Свои публикации в общей библиотеке со статусом (опубликовано, на проверке, снято). */
async function Publications({ locale, t }: Props) {
  const mine = await myLibraryItems();
  if (!mine.ok) return null;
  const d = t.shell.dash;
  const statuses = t.publicLibrary.statuses as Record<string, string>;
  return (
    <section aria-labelledby="my-publications" className="space-y-2">
      <SectionHead id="my-publications" title={d.publicationsTitle} href={`/${locale}/teacher/library`} link={d.publicationsAll} />
      {mine.data.length === 0 ? (
        <p className="border border-dashed border-border bg-card p-6 text-sm text-muted-foreground">{d.publicationsEmpty}</p>
      ) : (
        <ul className="divide-y divide-border border border-border bg-card" data-testid="my-publications">
          {mine.data.slice(0, 4).map((item) => (
            <li key={item.id}>
              <Link href={`/${locale}/teacher/library/${item.id}`} className="flex min-h-14 items-center gap-3 px-4 py-3 hover:bg-muted focus-visible:bg-muted">
                <span className="min-w-0 flex-1 truncate font-medium">{item.title}</span>
                <span
                  className={cn(
                    "shrink-0 border px-2 py-0.5 text-xs",
                    item.status === "published" ? "border-success text-success" : item.status === "removed" ? "border-destructive text-destructive" : "border-warning text-warning",
                  )}
                >
                  {statuses[item.status] ?? item.status}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

type ToolKey = keyof Dictionary["shell"]["tools"];
const TOOLS: { key: ToolKey; route: string; link: keyof Dictionary["cabinet"]; Icon: LucideIcon }[] = [
  { key: "ksp", route: "ksp", link: "kspLink", Icon: ClipboardList },
  { key: "sor", route: "sor", link: "sorLink", Icon: ClipboardCheck },
  { key: "ktp", route: "ktp", link: "ktpLink", Icon: CalendarRange },
  { key: "test", route: "test", link: "testLink", Icon: ListChecks },
  { key: "worksheet", route: "worksheet", link: "worksheetLink", Icon: NotebookPen },
  { key: "homework", route: "homework", link: "homeworkLink", Icon: BookOpenCheck },
  { key: "lecture", route: "lecture", link: "lectureLink", Icon: BookOpen },
  { key: "lab", route: "lab", link: "labLink", Icon: FlaskConical },
  { key: "methodical", route: "methodical", link: "methodicalLink", Icon: Lightbulb },
  { key: "tickets", route: "tickets", link: "ticketsLink", Icon: Ticket },
  { key: "presentation", route: "presentation", link: "presentationLink", Icon: Presentation },
];

/** Быстрые AI-инструменты (ТЗ): вся карточка нажимается, а имя ссылки — только название инструмента. */
function Tools({ locale, t }: Props) {
  const d = t.shell.dash;
  return (
    <section id="tools" aria-labelledby="tools-title" className="scroll-mt-20 space-y-3">
      <div>
        <h2 id="tools-title" className="text-lg font-semibold">
          {d.toolsTitle}
        </h2>
        <p className="text-sm text-muted-foreground">{d.toolsHint}</p>
      </div>
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {TOOLS.map(({ key, route, link, Icon }) => (
          <li key={key} className="group relative flex gap-3 border border-border bg-card p-4 transition-colors duration-150 focus-within:border-primary hover:border-primary">
            <span aria-hidden className="flex size-10 shrink-0 items-center justify-center bg-secondary text-primary group-hover:bg-primary group-hover:text-primary-foreground">
              <Icon className="size-5" />
            </span>
            <span className="min-w-0">
              <Link href={`/${locale}/teacher/${route}`} className="font-semibold after:absolute after:inset-0 focus-visible:outline-none">
                {t.cabinet[link]}
              </Link>
              <span className="mt-1 block text-sm text-muted-foreground">{t.shell.tools[key]}</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Promos({ locale, t }: Props) {
  const d = t.shell.dash;
  const cards = [
    { title: d.promoToolsTitle, text: d.promoToolsText, cta: d.promoToolsCta, href: `/${locale}/teacher#tools`, Icon: Sparkles, accent: true },
    { title: d.promoLibraryTitle, text: d.promoLibraryText, cta: d.promoLibraryCta, href: `/${locale}/teacher/library`, Icon: Library, accent: false },
  ];
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {cards.map(({ title, text, cta, href, Icon, accent }) => (
        <section key={title} aria-label={title} className={cn("flex gap-4 border p-6", accent ? "border-secondary bg-secondary text-secondary-foreground" : "border-border bg-card")}>
          <span aria-hidden className={cn("flex size-12 shrink-0 items-center justify-center", accent ? "bg-primary text-primary-foreground" : "bg-secondary text-primary")}>
            <Icon className="size-6" />
          </span>
          <div className="space-y-2">
            <h2 className="text-lg font-semibold">{title}</h2>
            <p className={cn("text-sm", accent ? "text-secondary-foreground" : "text-muted-foreground")}>{text}</p>
            <Link href={href} className={cn("inline-flex min-h-11 items-center gap-1 text-sm font-semibold underline-offset-4 hover:underline", accent ? "text-secondary-foreground underline" : "text-primary")}>
              {cta}
              <ArrowRight aria-hidden className="size-4" />
            </Link>
          </div>
        </section>
      ))}
    </div>
  );
}
