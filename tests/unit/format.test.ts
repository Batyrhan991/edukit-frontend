import { describe, expect, it } from "vitest";
import { fmt, formatDate, formatDateTime } from "@/lib/format";

describe("format", () => {
  it("fills template values and keeps unknown placeholders", () => {
    expect(fmt("Здравствуйте, {name}! {x}", { name: "Айгерім" })).toBe("Здравствуйте, Айгерім! {x}");
  });

  it("shows dates in Kazakhstan time on the server and in the browser alike", () => {
    // 19:30 UTC = 00:30 следующего дня по времени Казахстана (UTC+5), независимо от пояса машины, где идёт рендер.
    const text = formatDateTime("2026-11-30T19:30:00Z", "ru-RU");
    expect(text).toContain("1 дек");
    expect(text).toContain("00:30");
    expect(formatDateTime("2026-11-30T19:30:00Z", "en-US")).toContain("12:30");
  });

  it("builds the Kazakh date itself so the server and every browser print the same text", () => {
    expect(formatDateTime("2026-11-30T19:30:00Z", "kk-KZ")).toBe("2026 ж. 1 жел., 00:30");
    expect(formatDateTime("2027-01-05T03:05:00Z", "kk")).toBe("2027 ж. 5 қаң., 08:05");
    expect(formatDate("2026-11-30T19:30:00Z", "kk-KZ")).toBe("2026 ж. 1 жел.");
    expect(formatDate("2026-11-30T19:30:00Z", "ru-RU")).toContain("2026");
  });
});
