import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { LibraryActions } from "@/components/library/library-actions";
import { LibraryContent } from "@/components/library/library-content";
import { LoadingPanel, StatePanel } from "@/components/state-panel";
import { intlLocale } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";
import { getLibraryItem } from "@/lib/api/server";
import { fmt, formatDateTime } from "@/lib/format";
import { kindName } from "@/lib/public-library";

export default async function LibraryItemPage({ params }: PageProps<"/[locale]/teacher/library/[id]">) {
  const { locale, t } = await getDictionary();
  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-10 sm:px-6">
      <Link className="text-sm text-primary underline-offset-4 hover:underline" href={`/${locale}/teacher/library`}>
        ← {t.publicLibrary.title}
      </Link>
      <div className="mt-4">
        <Suspense fallback={<LoadingPanel label={t.states.loading} />}>
          <Item params={params} />
        </Suspense>
      </div>
    </div>
  );
}

/** Опубликованный материал или свой (в любом статусе); иначе сервер отвечает 404. */
async function Item({ params }: { params: PageProps<"/[locale]/teacher/library/[id]">["params"] }) {
  const { id } = await params;
  const { locale, t } = await getDictionary();
  const l = t.publicLibrary;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return <StatePanel variant="error" title={l.errors.notFound} />;
  const item = await getLibraryItem(id);
  if (!item.ok) {
    if (item.reason === "unauthorized") redirect(`/${locale}/login?next=/${locale}/teacher/library/${id}`);
    if (item.reason === "forbidden") return <StatePanel variant="forbidden" title={t.states.forbiddenTitle}>{t.ksp.errors.forbidden}</StatePanel>;
    return <StatePanel variant="error" title={item.reason === "disabled" ? l.errors.notFound : t.auth.errors.unavailable} />;
  }

  const data = item.data;
  return (
    <article className="space-y-6" data-testid="library-item">
      <header className="space-y-2">
        <h1 className="text-3xl font-bold tracking-tight">{data.title}</h1>
        <p className="text-sm text-muted-foreground">
          {kindName(data.kind, t.documents.library)} · {fmt(l.by, { name: data.authorName })} · {fmt(l.published, { date: formatDateTime(data.publishedAt, intlLocale[locale]) })}
        </p>
        {data.status !== "published" ? <StatePanel variant="offline" title={(l.statuses as Record<string, string>)[data.status] ?? data.status} /> : null}
        {data.description ? <p className="max-w-prose">{data.description}</p> : null}
      </header>
      <LibraryActions id={data.id} title={data.title} mine={data.mine} locale={locale} t={l} />
      <LibraryContent itemId={data.id} schema={data.contentSchema} content={data.content} title={data.title} tp={t.presentation} />
    </article>
  );
}
