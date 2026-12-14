import { describe, expect, it } from "vitest";
import { dueToInput, dueToIso, fileSize } from "@/lib/assignments";

describe("assignments", () => {
  it("reads the due field as Astana time and back", () => {
    expect(dueToIso("2026-12-20T18:00")).toBe("2026-12-20T13:00:00.000Z");
    expect(dueToInput("2026-12-20T13:00:00.000Z")).toBe("2026-12-20T18:00");
    expect(dueToInput(dueToIso("2027-01-01T00:30"))).toBe("2027-01-01T00:30");
  });

  it("treats an empty or broken field as no due date", () => {
    expect(dueToIso("")).toBeNull();
    expect(dueToIso("not a date")).toBeNull();
    expect(dueToInput(null)).toBe("");
  });

  it("formats file sizes", () => {
    expect(fileSize(1536 * 1024, "ru")).toBe("1,5 МБ");
    expect(fileSize(100, "en")).toBe("1 KB");
  });
});
