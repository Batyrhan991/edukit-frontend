import { describe, expect, it } from "vitest";
import { checkoutError, isPromoFormat, normalizePromo, num, planAction } from "@/lib/billing";
import en from "../../messages/en.json";
import kk from "../../messages/kk.json";
import ru from "../../messages/ru.json";

describe("billing", () => {
  it("offers to extend the current plan, upgrade at once and lower only later", () => {
    expect(planAction("free", "free")).toBe("none");
    expect(planAction("free", "pro")).toBe("upgrade");
    expect(planAction("pro", "pro")).toBe("extend");
    expect(planAction("pro", "premium")).toBe("upgrade");
    expect(planAction("premium", "pro")).toBe("lowerLater");
  });

  it("maps checkout errors and reads numbers", () => {
    expect(checkoutError(422, "billing.promo_invalid")).toBe("promoInvalid");
    expect(checkoutError(409, "billing.downgrade_at_period_end")).toBe("downgrade");
    expect(checkoutError(500)).toBe("unknown");
    expect(num("21492")).toBe(21492);
    expect(num(null)).toBe(0);
  });

  it("normalizes promo codes like the server", () => {
    expect(normalizePromo("  sale-20 ")).toBe("SALE-20");
    expect(isPromoFormat("sale-20")).toBe(true);
    expect(isPromoFormat("x y")).toBe(false);
    expect(isPromoFormat("ab")).toBe(false);
  });

  it("has the same billing keys in every language", () => {
    const keys = (o: object): string[] =>
      Object.entries(o).flatMap(([k, v]) => (v && typeof v === "object" ? keys(v).map((x) => `${k}.${x}`) : [k])).sort();
    expect(keys(kk.billing)).toEqual(keys(ru.billing));
    expect(keys(en.billing)).toEqual(keys(ru.billing));
    expect(keys(kk.admin.billing)).toEqual(keys(ru.admin.billing));
    expect(keys(en.admin.billing)).toEqual(keys(ru.admin.billing));
  });
});
