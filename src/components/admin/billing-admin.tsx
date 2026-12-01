"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { StatePanel } from "@/components/state-panel";
import { Button } from "@/components/ui/button";
import { intlLocale, type Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { api } from "@/lib/api/browser";
import { isPromoFormat, normalizePromo, num } from "@/lib/billing";
import { fmt, formatDate } from "@/lib/format";

type T = Dictionary["admin"]["billing"];
type ErrorKey = keyof T["errors"];

const fieldClass =
  "h-10 w-full rounded-sm border border-input bg-card px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm";

function useSave() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ErrorKey | null>(null);
  const [done, setDone] = useState(false);
  async function run(request: () => Promise<Response>) {
    setBusy(true);
    setError(null);
    setDone(false);
    const response = await request();
    setBusy(false);
    if (response.ok) {
      setDone(true);
      router.refresh();
      return true;
    }

    const body = (await response.json().catch(() => ({}))) as { errors?: Record<string, string[]> };
    setError(response.status === 400 ? (Object.values(body.errors ?? {}).flat().includes("taken") ? "taken" : "invalid") : "unknown");
    return false;
  }

  return { busy, error, done, run };
}

/** Цена и кредиты тарифа: новые условия — для новых оплат (сервер проверяет и пишет аудит). */
export function PlanTermsForm({ plan, name, t }: { plan: { code: string; monthlyPriceKzt: number | string; monthlyCredits: number | string }; name: string; t: T }) {
  const [price, setPrice] = useState(String(num(plan.monthlyPriceKzt)));
  const [credits, setCredits] = useState(String(num(plan.monthlyCredits)));
  const save = useSave();
  const free = plan.code === "free";

  return (
    <form
      className="space-y-3 border border-border bg-card p-4"
      aria-label={name}
      onSubmit={(e) => {
        e.preventDefault();
        void save.run(() => api("PUT", `/admin/billing/plans/${plan.code}`, { monthlyPriceKzt: Number(price), monthlyCredits: Number(credits) }));
      }}
    >
      <h3 className="font-semibold">{name}</h3>
      <label className="grid gap-1.5 text-sm font-medium">
        {t.price}
        <input type="number" min={free ? 0 : 1} max={free ? 0 : 1000000} required value={price} onChange={(e) => setPrice(e.target.value)} readOnly={free} className={fieldClass} />
      </label>
      <label className="grid gap-1.5 text-sm font-medium">
        {t.credits}
        <input type="number" min={0} max={100000} required value={credits} onChange={(e) => setCredits(e.target.value)} className={fieldClass} />
      </label>
      <Button type="submit" variant="outline" disabled={save.busy}>
        {t.save}
      </Button>
      {save.done ? <p role="status" className="text-sm text-success">{t.saved}</p> : null}
      {save.error ? <p role="alert" className="text-sm text-destructive">{t.errors[save.error]}</p> : null}
    </form>
  );
}

type Promo = { id: string; code: string; percent: number | string; validUntil?: string | null; maxUses?: number | string | null; usedCount: number | string; active: boolean };

/** Промокоды: создать (скидка %, срок и лимит — по желанию) и отключить. */
export function PromoCodes({ promos, locale, t }: { promos: Promo[]; locale: Locale; t: T }) {
  const [code, setCode] = useState("");
  const [percent, setPercent] = useState("10");
  const [until, setUntil] = useState("");
  const [maxUses, setMaxUses] = useState("");
  const save = useSave();
  const toggle = useSave();

  async function create(e: FormEvent) {
    e.preventDefault();
    if (!isPromoFormat(code)) return;
    // Дата без времени — конец этого дня по времени Казахстана (UTC+5).
    const validUntil = until ? new Date(`${until}T23:59:59+05:00`).toISOString() : null;
    const ok = await save.run(() => api("POST", "/admin/billing/promo-codes", { code: normalizePromo(code), percent: Number(percent), validUntil, maxUses: maxUses ? Number(maxUses) : null }));
    if (ok) {
      setCode("");
      setUntil("");
      setMaxUses("");
    }
  }

  return (
    <div className="space-y-4">
      <form onSubmit={create} className="grid gap-3 border border-border bg-card p-4 sm:grid-cols-2 lg:grid-cols-4" aria-label={t.create}>
        <label className="grid gap-1.5 text-sm font-medium">
          {t.code}
          <input
            value={code}
            onChange={(e) => setCode(e.target.value)}
            required
            maxLength={32}
            pattern="[A-Za-z0-9\-]{3,32}"
            className={`${fieldClass} uppercase`}
            aria-describedby="promo-code-hint"
          />
          <span id="promo-code-hint" className="text-xs font-normal text-muted-foreground">
            {t.codeHint}
          </span>
        </label>
        <label className="grid content-start gap-1.5 text-sm font-medium">
          {t.percent}
          <input type="number" min={1} max={100} required value={percent} onChange={(e) => setPercent(e.target.value)} className={fieldClass} />
        </label>
        <label className="grid content-start gap-1.5 text-sm font-medium">
          {t.validUntil}
          <input type="date" value={until} onChange={(e) => setUntil(e.target.value)} className={fieldClass} />
        </label>
        <label className="grid content-start gap-1.5 text-sm font-medium">
          {t.maxUses}
          <input type="number" min={1} value={maxUses} onChange={(e) => setMaxUses(e.target.value)} className={fieldClass} />
        </label>
        <div className="flex flex-wrap items-center gap-3 sm:col-span-2 lg:col-span-4">
          <Button type="submit" disabled={save.busy}>
            {t.create}
          </Button>
          {save.done ? <p role="status" className="text-sm text-success">{t.created}</p> : null}
          {save.error ? <p role="alert" className="text-sm text-destructive">{t.errors[save.error]}</p> : null}
        </div>
      </form>

      {promos.length === 0 ? (
        <p className="border border-dashed border-border bg-card p-6 text-sm text-muted-foreground">{t.noPromos}</p>
      ) : (
        <ul className="divide-y divide-border border border-border bg-card" data-testid="promo-codes">
          {promos.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3">
              <span className="font-mono font-semibold">{p.code}</span>
              <span className="text-sm">−{num(p.percent)} %</span>
              <span className="text-sm text-muted-foreground">
                {p.maxUses ? fmt(t.usedOf, { n: String(num(p.usedCount)), max: String(num(p.maxUses)) }) : fmt(t.used, { n: String(num(p.usedCount)) })}
              </span>
              {p.validUntil ? <span className="text-sm text-muted-foreground">{fmt(t.until, { date: formatDate(p.validUntil, intlLocale[locale]) })}</span> : null}
              <span className="ml-auto">
                {p.active ? (
                  <Button variant="outline" size="sm" disabled={toggle.busy} onClick={() => void toggle.run(() => api("POST", `/admin/billing/promo-codes/${p.id}/deactivate`))}>
                    {t.deactivate}
                  </Button>
                ) : (
                  <span className="border border-border px-2 py-0.5 text-xs text-muted-foreground">{t.inactive}</span>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

type Budget = { month: string; monthlyLimitKzt: number | string; spentKzt: number | string; reservedKzt: number | string; requests: number | string; paused: boolean; countsMock: boolean };

/** Общий бюджет AI за месяц: расход, удержание, лимит; лимит 0 — AI остановлен для всех. */
export function AiBudgetCard({ budget, locale, t }: { budget: Budget; locale: Locale; t: T }) {
  const [limit, setLimit] = useState(String(num(budget.monthlyLimitKzt)));
  const save = useSave();
  const spent = num(budget.spentKzt);
  const max = num(budget.monthlyLimitKzt);
  const percent = max > 0 ? Math.min(100, Math.round((spent / max) * 100)) : 100;
  const n = (v: number) => v.toLocaleString(intlLocale[locale]);

  return (
    <div className="space-y-4 border border-border bg-card p-5" data-testid="ai-budget">
      <p className="text-lg font-semibold">{fmt(t.spent, { spent: n(spent), limit: n(max) })}</p>
      <div className="h-2 bg-muted" aria-hidden>
        <div className={budget.paused ? "h-full bg-destructive" : "h-full bg-primary"} style={{ width: `${percent}%` }} />
      </div>
      <StatePanel variant={budget.paused ? "error" : "success"} title={budget.paused ? t.paused : t.running} />
      <p className="text-sm text-muted-foreground">
        {fmt(t.reserved, { n: n(num(budget.reservedKzt)) })} · {fmt(t.requests, { n: n(num(budget.requests)) })}
      </p>
      {!budget.countsMock ? <p className="text-sm text-muted-foreground">{t.mockNote}</p> : null}
      <form
        className="flex flex-wrap items-end gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          void save.run(() => api("PUT", "/admin/ai-budget", { monthlyLimitKzt: Number(limit) }));
        }}
      >
        <label className="grid gap-1.5 text-sm font-medium">
          {t.limit}
          <input type="number" min={0} max={100000000} required value={limit} onChange={(e) => setLimit(e.target.value)} className={`${fieldClass} w-48`} />
        </label>
        <Button type="submit" variant="outline" disabled={save.busy}>
          {t.save}
        </Button>
        <Button type="button" variant="destructive" disabled={save.busy || max === 0} onClick={() => {
          setLimit("0");
          void save.run(() => api("PUT", "/admin/ai-budget", { monthlyLimitKzt: 0 }));
        }}>
          {t.stop}
        </Button>
      </form>
      {save.done ? <p role="status" className="text-sm text-success">{t.saved}</p> : null}
      {save.error ? <p role="alert" className="text-sm text-destructive">{t.errors[save.error]}</p> : null}
    </div>
  );
}
