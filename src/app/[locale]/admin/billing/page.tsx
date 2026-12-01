import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AiBudgetCard, PlanTermsForm, PromoCodes } from "@/components/admin/billing-admin";
import { LoadingPanel, StatePanel } from "@/components/state-panel";
import { getDictionary } from "@/i18n/dictionaries";
import { getAiBudget, getPlans, getPromoCodes } from "@/lib/api/server";

export default async function AdminBillingPage() {
  const { locale, t } = await getDictionary();
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6">
      <Link className="text-sm text-primary underline-offset-4 hover:underline" href={`/${locale}/admin`}>
        ← {t.admin.title}
      </Link>
      <h1 className="mt-2 text-3xl font-bold tracking-tight">{t.admin.billing.title}</h1>
      <p className="mt-2 max-w-prose text-muted-foreground">{t.admin.billing.intro}</p>
      <div className="mt-8">
        <Suspense fallback={<LoadingPanel label={t.states.loading} />}>
          <Content />
        </Suspense>
      </div>
    </div>
  );
}

/** Тарифы, промокоды и бюджет AI (ADR-0062, ADR-0063). Доступ проверяет сервер: администратор с 2FA. */
async function Content() {
  const { locale, t } = await getDictionary();
  const a = t.admin.billing;
  const [budget, promos, plans] = await Promise.all([getAiBudget(), getPromoCodes(), getPlans()]);
  if (!budget.ok) {
    if (budget.reason === "unauthorized") redirect(`/${locale}/login?next=/${locale}/admin/billing`);
    if (budget.reason === "forbidden") return <StatePanel variant="forbidden" title={t.states.forbiddenTitle}>{t.admin.forbidden}</StatePanel>;
    return <StatePanel variant="error" title={t.auth.errors.unavailable} />;
  }

  const names = t.billing.planNames as Record<string, string>;
  return (
    <div className="space-y-12">
      <section aria-labelledby="budget-title" className="space-y-3">
        <h2 id="budget-title" className="text-xl font-semibold">
          {a.budgetTitle}
        </h2>
        <AiBudgetCard budget={budget.data} locale={locale} t={a} />
      </section>

      {/* Тарифы и промокоды — когда модуль оплаты включён. */}
      {plans.ok && promos.ok ? (
        <>
          <section aria-labelledby="plans-title" className="space-y-3">
            <h2 id="plans-title" className="text-xl font-semibold">
              {a.plansTitle}
            </h2>
            <p className="text-sm text-muted-foreground">{a.plansHint}</p>
            <div className="grid gap-4 md:grid-cols-3">
              {plans.data.plans.map((plan) => (
                <PlanTermsForm key={plan.code} plan={plan} name={names[plan.code] ?? plan.code} t={a} />
              ))}
            </div>
          </section>
          <section aria-labelledby="promo-title" className="space-y-3">
            <h2 id="promo-title" className="text-xl font-semibold">
              {a.promoTitle}
            </h2>
            <PromoCodes promos={promos.data} locale={locale} t={a} />
          </section>
        </>
      ) : (
        <StatePanel variant="offline" title={t.billing.unavailable} />
      )}
    </div>
  );
}
