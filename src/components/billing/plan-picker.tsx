"use client";

import { Check, Coins, LoaderCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { StatePanel } from "@/components/state-panel";
import { Button } from "@/components/ui/button";
import { intlLocale, type Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { api } from "@/lib/api/browser";
import { checkoutError, num, planAction, type CheckoutErrorKey, type Period } from "@/lib/billing";
import { fmt, formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";

type T = Dictionary["billing"];
type Plan = { code: string; monthlyPriceKzt: number | string; yearlyPriceKzt: number | string; monthlyCredits: number | string };

const fieldClass =
  "h-10 w-full rounded-sm border border-input bg-card px-3 text-base uppercase outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm";

/**
 * Выбор тарифа (ADR-0062): период месяц/год, промокод, кнопка у каждого платного тарифа. Сервер считает сумму,
 * зачёт и проверяет промокод; дешевле действующего — только после окончания периода (подсказка с датой).
 */
export function PlanPicker({
  plans,
  current,
  paidUntil,
  yearDiscount,
  locale,
  t,
}: {
  plans: Plan[];
  current: string;
  paidUntil: string | null;
  yearDiscount: number;
  locale: Locale;
  t: T;
}) {
  const router = useRouter();
  const [period, setPeriod] = useState<Period>("month");
  const [promo, setPromo] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<{ key: CheckoutErrorKey; date?: string } | null>(null);
  const money = (n: number) => new Intl.NumberFormat(intlLocale[locale], { maximumFractionDigits: 0 }).format(n) + " ₸";
  const until = paidUntil ? formatDate(paidUntil, intlLocale[locale]) : "";

  async function checkout(e: FormEvent<HTMLFormElement>, plan: string) {
    e.preventDefault();
    setBusy(plan);
    setError(null);
    const response = await api("POST", "/billing/checkout", { plan, period, promoCode: promo.trim() || null });
    if (response.ok) {
      const payment = (await response.json()) as { id: string };
      router.push(`/${locale}/teacher/billing/pay/${payment.id}`);
      // Страница тарифов остаётся в памяти роутера: при возврате кнопка не должна «крутиться».
      setBusy(null);
      return;
    }

    const body = (await response.json().catch(() => ({}))) as { code?: string; paidUntil?: string };
    setError({ key: checkoutError(response.status, body.code), date: body.paidUntil ? formatDate(body.paidUntil, intlLocale[locale]) : undefined });
    setBusy(null);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-4">
        <fieldset className="flex border border-border bg-card">
          <legend className="mb-1.5 text-sm font-medium">{t.periodLabel}</legend>
          {(["month", "year"] as const).map((p) => (
            <label
              key={p}
              className={cn(
                "flex min-h-10 cursor-pointer items-center px-4 text-sm has-focus-visible:ring-3 has-focus-visible:ring-ring/50",
                period === p ? "bg-primary font-semibold text-primary-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              <input type="radio" name="period" value={p} checked={period === p} onChange={() => setPeriod(p)} className="sr-only" />
              {p === "month" ? t.month : fmt(t.year, { n: String(yearDiscount) })}
            </label>
          ))}
        </fieldset>
        <label className="grid min-w-56 flex-1 gap-1.5 text-sm font-medium sm:max-w-xs">
          {t.promo}
          <input value={promo} onChange={(e) => setPromo(e.target.value)} maxLength={32} autoComplete="off" className={fieldClass} aria-describedby="promo-hint" />
        </label>
        <p id="promo-hint" className="basis-full text-xs text-muted-foreground">
          {t.promoHint}
        </p>
      </div>

      {error ? <StatePanel variant="error" title={error.key === "downgrade" ? fmt(t.errors.downgrade, { date: error.date ?? until }) : t.errors[error.key]} /> : null}

      <ul className="grid gap-4 md:grid-cols-3" data-testid="plans">
        {plans.map((plan) => {
          const action = planAction(current, plan.code);
          const isCurrent = plan.code === current;
          const price = num(period === "year" ? plan.yearlyPriceKzt : plan.monthlyPriceKzt);
          const name = (t.planNames as Record<string, string>)[plan.code] ?? plan.code;
          return (
            <li
              key={plan.code}
              className={cn("flex flex-col gap-4 border bg-card p-5", isCurrent ? "border-primary" : "border-border", plan.code === "pro" && !isCurrent && "border-t-4 border-t-primary")}
            >
              <div className="flex items-start justify-between gap-2">
                <h3 className="text-lg font-semibold">{name}</h3>
                {isCurrent ? (
                  <span className="flex items-center gap-1 bg-secondary px-2 py-0.5 text-xs font-medium text-secondary-foreground">
                    <Check aria-hidden className="size-3.5" />
                    {t.currentBadge}
                  </span>
                ) : null}
              </div>
              <p>
                <span className="text-3xl font-bold tabular-nums">{money(plan.code === "free" ? 0 : price)}</span>{" "}
                <span className="text-sm text-muted-foreground">{period === "year" ? t.perYear : t.perMonth}</span>
              </p>
              <p className="flex items-center gap-2 text-sm">
                <Coins aria-hidden className="size-4 text-primary" />
                {fmt(t.creditsPerMonth, { n: num(plan.monthlyCredits).toLocaleString(intlLocale[locale]) })}
              </p>
              <div className="mt-auto">
                {action === "none" ? (
                  <p className="text-sm text-muted-foreground">{t.freeForever}</p>
                ) : action === "lowerLater" ? (
                  <p className="text-sm text-muted-foreground">{fmt(t.downgradeNote, { date: until })}</p>
                ) : (
                  <form onSubmit={(e) => checkout(e, plan.code)}>
                    <Button type="submit" size="lg" className="w-full" variant={action === "extend" ? "outline" : "default"} disabled={busy !== null}>
                      {busy === plan.code ? <LoaderCircle aria-hidden className="animate-spin motion-reduce:animate-none" /> : null}
                      {fmt(action === "extend" ? t.extend : t.choose, { plan: name })}
                    </Button>
                  </form>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      <p className="text-sm text-muted-foreground">{t.upgradeNote}</p>
    </div>
  );
}
