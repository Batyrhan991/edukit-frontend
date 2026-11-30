import { describe, expect, it } from "vitest";
import { fmt, formatDateTime } from "@/lib/format";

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
});
