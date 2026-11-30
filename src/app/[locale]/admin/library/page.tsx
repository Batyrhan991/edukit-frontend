import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ModerationCard } from "@/components/admin/moderation-card";
import { LoadingPanel, StatePanel } from "@/components/state-panel";
import { getDictionary } from "@/i18n/dictionaries";
import { getMfaStatus, getModerationQueue } from "@/lib/api/server";
import { kindName } from "@/lib/public-library";

export default async function LibraryModerationPage({ searchParams }: PageProps<"/[locale]/admin/library">) {
  const { locale, t } = await getDictionary();
  const m = t.admin.library;
  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-10 sm:px-6">
      <Link className="text-sm text-primary underline-offset-4 hover:underline" href={`/${locale}/admin`}>
        ← {t.admin.title}
      </Link>
      <h1 className="mt-2 text-3xl font-bold tracking-tight">{m.title}</h1>
      <p className="mt-2 max-w-prose text-muted-foreground">{m.intro}</p>
      <Suspense fallback={<LoadingPanel label={t.states.loading} />}>
        <Tabs searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

/** Вкладки и очередь: параметры адреса читаются внутри Suspense (требование частичной предварительной отрисовки). */
async function Tabs({ searchParams }: { searchParams: PageProps<"/[locale]/admin/library">["searchParams"] }) {
  const { locale, t } = await getDictionary();
  const m = t.admin.library;
  const status = (await searchParams).status === "removed" ? "removed" : "review";
  return (
    <>
      <nav className="mt-6 flex gap-2" aria-label={m.title}>
        {(["review", "removed"] as const).map((s) => (
          <Link
            key={s}
            href={`/${locale}/admin/library${s === "removed" ? "?status=removed" : ""}`}
            aria-current={s === status ? "page" : undefined}
            className={`border px-3 py-1.5 text-sm ${s === status ? "border-primary bg-primary text-primary-foreground" : "border-border"}`}
          >
            {s === "review" ? m.reviewTab : m.removedTab}
          </Link>
        ))}
      </nav>
      <div className="mt-6">
        <Queue status={status} />
      </div>
    </>
  );
}

async function Queue({ status }: { status: "review" | "removed" }) {
  const { locale, t } = await getDictionary();
  const queue = await getModerationQueue(status);
  if (!queue.ok) {
    if (queue.reason === "unauthorized") redirect(`/${locale}/login?next=/${locale}/admin/library`);
    if (queue.reason === "forbidden") {
      const mfa = await getMfaStatus();
      if (mfa.ok && mfa.data.required && !mfa.data.enabled) redirect(`/${locale}/settings/security`);
      return <StatePanel variant="forbidden" title={t.states.forbiddenTitle}>{t.admin.forbidden}</StatePanel>;
    }

    return <StatePanel variant="error" title={t.auth.errors.unavailable} />;
  }

  if (queue.data.length === 0) return <StatePanel variant="empty" title={t.admin.library.empty} />;
  const reasons = t.publicLibrary.reasons as Record<string, string>;
  const statuses = t.publicLibrary.statuses as Record<string, string>;
  return (
    <ul className="space-y-4" data-testid="moderation-queue">
      {queue.data.map((item) => (
        <ModerationCard
          key={item.id}
          item={item}
          kindLabel={kindName(item.kind, t.documents.library)}
          reasonLabel={item.reviewReason ? (reasons[item.reviewReason] ?? item.reviewReason) : (statuses[item.status] ?? item.status)}
          t={t.admin.library}
          tp={t.presentation}
        />
      ))}
    </ul>
  );
}
