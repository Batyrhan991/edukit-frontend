import { BookOpen } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { LoadingPanel, StatePanel } from "@/components/state-panel";
import { Button } from "@/components/ui/button";
import { intlLocale } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";
import { browseLibrary, myLibraryItems } from "@/lib/api/server";
import { fmt, formatDateTime } from "@/lib/format";
import { DOCUMENT_KINDS, kindName, parsePublicQuery, PUBLIC_PAGE_SIZE } from "@/lib/public-library";

type SearchParams = PageProps<"/[locale]/teacher/library">["searchParams"];

const fieldClass =
  "h-10 w-full rounded-sm border border-input bg-background px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm";

export default async function PublicLibraryPage({ searchParams }: PageProps<"/[locale]/teacher/library">) {
  const { locale, t } = await getDictionary();
  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-10 sm:px-6">
      <Link className="text-sm text-primary underline-offset-4 hover:underline" href={`/${locale}/teacher`}>
        {t.publicLibrary.back}
      </Link>
      <h1 className="mt-2 text-3xl font-bold tracking-tight">{t.publicLibrary.title}</h1>
      <p className="mt-2 max-w-prose text-muted-foreground">{t.publicLibrary.intro}</p>
      <div className="mt-8 space-y-10">
        <Suspense fallback={<LoadingPanel label={t.states.loading} />}>
          <Catalog searchParams={searchParams} />
        </Suspense>
        <Suspense fallback={<LoadingPanel label={t.states.loading} />}>
          <MyPublications />
        </Suspense>
      </div>
    </div>
  );
}

/** Каталог: поиск и вид — обычная форма GET (работает без JavaScript, адрес можно сохранить). */
async function Catalog({ searchParams }: { searchParams: SearchParams }) {
  const { locale, t } = await getDictionary();
  const l = t.publicLibrary;
  const kinds = t.documents.library;
  const query = parsePublicQuery(await searchParams);
  const base = `/${locale}/teacher/library`;
  const page = await browseLibrary({ q: query.q || undefined, kind: query.kind, offset: (query.page - 1) * PUBLIC_PAGE_SIZE, limit: PUBLIC_PAGE_SIZE });
  if (!page.ok) {
    if (page.reason === "unauthorized") redirect(`/${locale}/login?next=${base}`);
    if (page.reason === "forbidden") return <StatePanel variant="forbidden" title={t.states.forbiddenTitle}>{t.ksp.errors.forbidden}</StatePanel>;
    return <StatePanel variant="error" title={t.auth.errors.unavailable} />;
  }

  const total = Number(page.data.total);
  const filtered = query.q !== "" || query.kind !== undefined;
  const pages = Math.max(1, Math.ceil(total / PUBLIC_PAGE_SIZE));
  const href = (p: number) => `${base}?${new URLSearchParams({ ...(query.q ? { q: query.q } : {}), ...(query.kind ? { kind: query.kind } : {}), page: String(p) })}`;

  return (
    <section className="space-y-4" aria-labelledby="catalog-title">
      <h2 id="catalog-title" className="sr-only">
        {l.title}
      </h2>
      <form role="search" action={base} method="get" className="grid gap-3 border border-border bg-card p-4 sm:grid-cols-[1fr_12rem_auto] sm:items-end">
        <label className="grid gap-1.5 text-sm font-medium">
          {l.searchLabel}
          <input type="search" name="q" defaultValue={query.q} maxLength={200} placeholder={l.searchPlaceholder} className={fieldClass} />
        </label>
        <label className="grid gap-1.5 text-sm font-medium">
          {l.kindLabel}
          <select name="kind" defaultValue={query.kind ?? ""} className={fieldClass}>
            <option value="">{l.kindAll}</option>
            {DOCUMENT_KINDS.map((k) => (
              <option key={k} value={k}>
                {kindName(k, kinds)}
              </option>
            ))}
          </select>
        </label>
        <div className="flex gap-2">
          <Button type="submit" size="lg" className="h-10">
            {l.find}
          </Button>
          {filtered ? (
            <Button asChild variant="secondary" size="lg" className="h-10">
              <a href={base}>{l.reset}</a>
            </Button>
          ) : null}
        </div>
      </form>

      <p className="text-sm text-muted-foreground" role="status">
        {fmt(l.found, { count: String(total) })}
      </p>

      {total === 0 ? (
        <StatePanel variant="empty" title={filtered ? l.noResults : l.empty} />
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2" data-testid="library-catalog">
          {page.data.items.map((item) => (
            <li key={item.id} className="border border-border bg-card p-4">
              <Link href={`${base}/${item.id}`} className="flex items-start gap-3 underline-offset-4 hover:underline">
                <BookOpen aria-hidden className="mt-0.5 size-5 shrink-0 text-primary" />
                <span className="min-w-0">
                  <span className="block font-medium">{item.title}</span>
                  <span className="block text-sm text-muted-foreground">
                    {kindName(item.kind, kinds)} · {fmt(l.by, { name: item.authorName })}
                  </span>
                </span>
              </Link>
              {item.description ? <p className="mt-2 line-clamp-3 text-sm">{item.description}</p> : null}
              <p className="mt-2 text-xs text-muted-foreground">{fmt(l.published, { date: formatDateTime(item.publishedAt, intlLocale[locale]) })}</p>
            </li>
          ))}
        </ul>
      )}

      {pages > 1 ? (
        <nav className="flex items-center justify-between gap-2" aria-label={l.title}>
          {query.page > 1 ? (
            <Button asChild variant="outline">
              <Link href={href(query.page - 1)}>←</Link>
            </Button>
          ) : (
            <span />
          )}
          <span className="text-sm text-muted-foreground">
            {query.page} / {pages}
          </span>
          {query.page < pages ? (
            <Button asChild variant="outline">
              <Link href={href(query.page + 1)}>→</Link>
            </Button>
          ) : (
            <span />
          )}
        </nav>
      ) : null}
    </section>
  );
}

/** Свои публикации со статусом и причиной снятия (её пишет администратор). */
async function MyPublications() {
  const { locale, t } = await getDictionary();
  const l = t.publicLibrary;
  const mine = await myLibraryItems();
  if (!mine.ok) return null;
  return (
    <section className="space-y-3" aria-labelledby="mine-title">
      <h2 id="mine-title" className="text-xl font-semibold">
        {l.mineTitle}
      </h2>
      {mine.data.length === 0 ? (
        <p className="text-sm text-muted-foreground">{l.mineEmpty}</p>
      ) : (
        <ul className="divide-y divide-border border border-border bg-card" data-testid="my-publications">
          {mine.data.map((item) => (
            <li key={item.id} className="space-y-1 px-4 py-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Link href={`/${locale}/teacher/library/${item.id}`} className="font-medium underline-offset-4 hover:underline">
                  {item.title}
                </Link>
                <span
                  className={`border px-2 py-0.5 text-xs ${item.status === "published" ? "border-success text-success" : item.status === "removed" ? "border-destructive text-destructive" : "border-warning text-warning"}`}
                  data-testid="publication-status"
                >
                  {(l.statuses as Record<string, string>)[item.status] ?? item.status}
                </span>
              </div>
              {item.reviewReason ? <p className="text-sm text-muted-foreground">{(l.reasons as Record<string, string>)[item.reviewReason] ?? item.reviewReason}</p> : null}
              {item.moderatorNote ? <p className="text-sm">{fmt(l.moderatorNote, { note: item.moderatorNote })}</p> : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
