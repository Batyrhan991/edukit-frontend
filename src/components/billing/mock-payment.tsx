"use client";

import { CreditCard, LoaderCircle, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { StatePanel } from "@/components/state-panel";
import { Button } from "@/components/ui/button";
import { intlLocale, type Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { api } from "@/lib/api/browser";
import { num } from "@/lib/billing";
import { fmt, formatDate } from "@/lib/format";

type Payment = {
  id: string;
  plan: string;
  period: string;
  listPriceKzt: number | string;
  discountKzt: number | string;
  prorationKzt: number | string;
  amountKzt: number | string;
  promoCode?: string | null;
  status: string;
};

/**
 * Учебная оплата (ADR-0062): сводка суммы и две кнопки — «оплатить» и «отказ банка». Сервер проводит событие тем же
 * путём, что и будущий банк; результат (тариф, срок) — из ответа сервера, а не из страницы.
 */
export function MockPayment({ payment: initial, locale, t }: { payment: Payment; locale: Locale; t: Dictionary["billing"] }) {
  const router = useRouter();
  const [payment, setPayment] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [paidUntil, setPaidUntil] = useState<string | null>(null);
  const p = t.pay;
  const name = (t.planNames as Record<string, string>)[payment.plan] ?? payment.plan;
  const money = (n: number | string) => new Intl.NumberFormat(intlLocale[locale], { maximumFractionDigits: 0 }).format(num(n)) + " ₸";

  async function pay(success: boolean) {
    setBusy(true);
    setError(false);
    const response = await api("POST", `/billing/payments/${payment.id}/mock-pay`, { success });
    if (!response.ok) {
      setError(true);
      setBusy(false);
      return;
    }

    const next = (await response.json()) as Payment;
    setPayment(next);
    if (next.status === "paid") {
      const subscription = await api("GET", "/billing/subscription");
      if (subscription.ok) setPaidUntil(((await subscription.json()) as { paidUntil?: string | null }).paidUntil ?? null);
      router.refresh();
    }

    setBusy(false);
  }

  const rows: [string, string][] = [
    [p.planRow, name],
    [p.periodRow, (t.periods as Record<string, string>)[payment.period] ?? payment.period],
    [p.price, money(payment.listPriceKzt)],
    ...(num(payment.discountKzt) > 0 ? [[fmt(p.discount, { code: payment.promoCode ?? "" }), `− ${money(payment.discountKzt)}`] as [string, string]] : []),
    ...(num(payment.prorationKzt) > 0 ? [[p.proration, `− ${money(payment.prorationKzt)}`] as [string, string]] : []),
  ];

  return (
    <div className="space-y-6">
      <p className="flex items-start gap-2 border border-warning bg-card p-4 text-sm" role="note">
        <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0 text-warning" />
        {p.mockNote}
      </p>
      <dl className="divide-y divide-border border border-border bg-card" data-testid="payment-summary">
        {rows.map(([label, value]) => (
          <div key={label} className="flex justify-between gap-4 px-4 py-3">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="text-right tabular-nums">{value}</dd>
          </div>
        ))}
        <div className="flex justify-between gap-4 px-4 py-3 text-lg font-bold">
          <dt>{p.total}</dt>
          <dd className="tabular-nums">{money(payment.amountKzt)}</dd>
        </div>
      </dl>

      {payment.status === "pending" ? (
        <div className="flex flex-wrap gap-3">
          <Button size="lg" className="h-11" onClick={() => pay(true)} disabled={busy}>
            {busy ? <LoaderCircle aria-hidden className="animate-spin motion-reduce:animate-none" /> : <CreditCard aria-hidden />}
            {p.payButton}
          </Button>
          <Button size="lg" className="h-11" variant="outline" onClick={() => pay(false)} disabled={busy}>
            {p.failButton}
          </Button>
        </div>
      ) : payment.status === "paid" ? (
        <StatePanel variant="success" title={fmt(p.paid, { plan: name, date: paidUntil ? formatDate(paidUntil, intlLocale[locale]) : "—" })} />
      ) : (
        <StatePanel variant="error" title={payment.status === "expired" ? p.expired : p.failed} />
      )}
      {error ? <StatePanel variant="error" title={p.payError} /> : null}
      <Link className="inline-flex min-h-11 items-center text-sm font-medium text-primary underline-offset-4 hover:underline" href={`/${locale}/teacher/billing`}>
        ← {p.back}
      </Link>
    </div>
  );
}
