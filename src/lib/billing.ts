/** Тарифы по возрастанию (как на сервере, ADR-0062). */
export const PLAN_CODES = ["free", "pro", "premium"] as const;
export type PlanCode = (typeof PLAN_CODES)[number];
export type Period = "month" | "year";

export const planRank = (plan: string): number => PLAN_CODES.indexOf(plan as PlanCode);

/**
 * Что можно сделать с тарифом в карточке: текущий платный — продлить; дороже текущего — перейти сразу;
 * дешевле действующего платного — только после окончания периода; Free не покупается.
 */
export function planAction(current: string, target: string): "none" | "extend" | "upgrade" | "lowerLater" {
  if (target === "free") return "none";
  if (target === current) return "extend";
  return planRank(target) > planRank(current) ? "upgrade" : "lowerLater";
}

/** Числа из API приходят как number | string (OpenAPI int) — приводим к number. */
export const num = (value: number | string | null | undefined): number => (value === null || value === undefined ? 0 : Number(value));

export type CheckoutErrorKey = "promoInvalid" | "downgrade" | "unknown";

/** Код ошибки оформления → ключ текста. */
export function checkoutError(status: number, code?: string): CheckoutErrorKey {
  if (status === 422 || code === "billing.promo_invalid") return "promoInvalid";
  if (status === 409 || code === "billing.downgrade_at_period_end") return "downgrade";
  return "unknown";
}

/** Промокод как на сервере: заглавные латинские буквы, цифры и дефис, 3–32 знака. */
export function normalizePromo(code: string): string {
  return code.trim().toUpperCase();
}

export const isPromoFormat = (code: string): boolean => /^[A-Z0-9-]{3,32}$/.test(normalizePromo(code));
