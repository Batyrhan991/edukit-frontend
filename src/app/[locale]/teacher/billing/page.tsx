import { CalendarCheck, Coins } from "lucide-react";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { PlanPicker } from "@/components/billing/plan-picker";
import { LoadingPanel, StatePanel } from "@/components/state-panel";
import { intlLocale } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";
import { getPlans, getSubscription, listPayments } from "@/lib/api/server";
import { num } from "@/lib/billing";
import { fmt, formatDate, formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";

export default async function BillingPage() {
  const { t } = await getDictionary();
  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6">
      <h1 className="text-3xl font-bold tracking-tight">{t.billing.title}</h1>
      <p className="mt-2 max-w-prose text-muted-foreground">{t.billing.intro}</p>
      <div className="mt-8">
        <Suspense fallback={<LoadingPanel label={t.states.loading} />}>
          <Billing />
        </Suspense>
      </div>
    </div>
  );
}

/** Тариф учителя (ADR-0062): текущий, выбор и история. Права и суммы — на сервере. */
async function Billing() {
  const { locale, t } = await getDictionary();
  const b = t.billing;
  const [plans, subscription, payments] = await Promise.all([getPlans(), getSubscription(), listPayments()]);
  if (!subscription.ok) {
    if (subscription.reason === "unauthorized") redirect(`/${locale}/login?next=/${locale}/teacher/billing`);
    if (subscription.reason === "forbidden") return <StatePanel variant="forbidden" title={t.states.forbiddenTitle} />;
    return <StatePanel variant="offline" title={subscription.reason === "disabled" ? b.unavailable : t.auth.errors.unavailable} />;
  }

  if (!plans.ok) return <StatePanel variant="error" title={t.auth.errors.unavailable} />;
  const s = subscription.data;
  const names = b.planNames as Record<string, string>;
  const statuses = b.statuses as Record<string, string>;
  const periods = b.periods as Record<string, string>;
  const money = (n: number | string) => new Intl.NumberFormat(intlLocale[locale], { maximumFractionDigits: 0 }).format(num(n)) + " ₸";

  return (
    <div className="space-y-10">
      <section aria-labelledby="current-plan" className="flex flex-wrap items-center gap-x-8 gap-y-3 border border-border bg-card p-5" data-testid="current-plan">
        <div>
          <h2 id="current-plan" className="text-sm text-muted-foreground">
            {b.current}
          </h2>
          <p className="text-2xl font-bold">{names[s.plan] ?? s.plan}</p>
        </div>
        <p className="flex items-center gap-2 text-sm">
          <Coins aria-hidden className="size-4 text-primary" />
          {fmt(b.creditsPerMonth, { n: num(s.monthlyCredits).toLocaleString(intlLocale[locale]) })}
        </p>
        <p className="flex items-center gap-2 text-sm">
          <CalendarCheck aria-hidden className="size-4 text-primary" />
          {s.paidUntil ? fmt(b.paidUntil, { date: formatDate(s.paidUntil, intlLocale[locale]) }) : b.freeForever}
        </p>
      </section>

      <section aria-labelledby="plans-title" className="space-y-3">
        <h2 id="plans-title" className="text-xl font-semibold">
          {b.plansTitle}
        </h2>
        {plans.data.preliminary ? <p className="text-sm text-muted-foreground">{b.preliminary}</p> : null}
        <PlanPicker plans={plans.data.plans} current={s.plan} paidUntil={s.paidUntil ?? null} yearDiscount={num(plans.data.yearDiscountPercent)} locale={locale} t={b} />
      </section>

      <section aria-labelledby="history-title" className="space-y-3">
        <h2 id="history-title" className="text-xl font-semibold">
          {b.history}
        </h2>
        {!payments.ok || payments.data.length === 0 ? (
          <p className="border border-dashed border-border bg-card p-6 text-sm text-muted-foreground">{b.historyEmpty}</p>
        ) : (
          <div className="overflow-x-auto border border-border bg-card">
            <table className="w-full text-left text-sm" data-testid="payments">
              <thead className="border-b border-border bg-muted text-muted-foreground">
                <tr>
                  <th scope="col" className="px-4 py-2.5 font-medium">{b.date}</th>
                  <th scope="col" className="px-4 py-2.5 font-medium">{b.plan}</th>
                  <th scope="col" className="px-4 py-2.5 text-right font-medium">{b.amount}</th>
                  <th scope="col" className="px-4 py-2.5 font-medium">{b.status}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {payments.data.map((p) => (
                  <tr key={p.id}>
                    <td className="whitespace-nowrap px-4 py-2.5">{formatDateTime(p.paidAt ?? p.createdAt, intlLocale[locale])}</td>
                    <td className="px-4 py-2.5">
                      {names[p.plan] ?? p.plan} · {periods[p.period] ?? p.period}
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-right tabular-nums">{money(p.amountKzt)}</td>
                    <td className="px-4 py-2.5">
                      <span
                        className={cn(
                          "border px-2 py-0.5 text-xs",
                          p.status === "paid" ? "border-success text-success" : p.status === "failed" ? "border-destructive text-destructive" : "border-border text-muted-foreground",
                        )}
                      >
                        {statuses[p.status] ?? p.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
