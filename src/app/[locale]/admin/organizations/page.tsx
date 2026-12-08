import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { OrganizationCard } from "@/components/admin/organization-card";
import { LoadingPanel, StatePanel } from "@/components/state-panel";
import { getDictionary } from "@/i18n/dictionaries";
import { getAdminOrganizations, getMfaStatus } from "@/lib/api/server";

const STATUSES = ["pending", "active", "rejected"] as const;
type Status = (typeof STATUSES)[number];

/** Заявки учреждений (ADR-0083): проверка администратором платформы. */
export default async function OrganizationsAdminPage({ searchParams }: PageProps<"/[locale]/admin/organizations">) {
  const { locale, t } = await getDictionary();
  const m = t.admin.organizations;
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

async function Tabs({ searchParams }: { searchParams: PageProps<"/[locale]/admin/organizations">["searchParams"] }) {
  const { locale, t } = await getDictionary();
  const m = t.admin.organizations;
  const raw = (await searchParams).status;
  const status: Status = (STATUSES as readonly string[]).includes(raw as string) ? (raw as Status) : "pending";
  return (
    <>
      <nav className="mt-6 flex flex-wrap gap-2" aria-label={m.title}>
        {STATUSES.map((s) => (
          <Link
            key={s}
            href={`/${locale}/admin/organizations${s === "pending" ? "" : `?status=${s}`}`}
            aria-current={s === status ? "page" : undefined}
            className={`border px-3 py-1.5 text-sm ${s === status ? "border-primary bg-primary text-primary-foreground" : "border-border"}`}
          >
            {m.tabs[s]}
          </Link>
        ))}
      </nav>
      <div className="mt-6">
        <Queue status={status} />
      </div>
    </>
  );
}

async function Queue({ status }: { status: Status }) {
  const { locale, t } = await getDictionary();
  const list = await getAdminOrganizations(status);
  if (!list.ok) {
    if (list.reason === "unauthorized") redirect(`/${locale}/login?next=/${locale}/admin/organizations`);
    if (list.reason === "forbidden") {
      const mfa = await getMfaStatus();
      if (mfa.ok && mfa.data.required && !mfa.data.enabled) redirect(`/${locale}/settings/security`);
      return <StatePanel variant="forbidden" title={t.states.forbiddenTitle}>{t.admin.forbidden}</StatePanel>;
    }

    return <StatePanel variant="error" title={list.reason === "disabled" ? t.auth.errors.moduleDisabled : t.auth.errors.unavailable} />;
  }

  if (list.data.length === 0) return <StatePanel variant="empty" title={t.admin.organizations.empty} />;
  return (
    <ul className="space-y-4" data-testid="org-review-queue">
      {list.data.map((item) => (
        <OrganizationCard key={item.id} item={item} t={t.admin.organizations} />
      ))}
    </ul>
  );
}
