import { describe, expect, it } from "vitest";
import { activeSection, cabinetHref, CABINET_SECTIONS, creditPercent, initials } from "@/lib/cabinet-nav";
import en from "../../messages/en.json";
import kk from "../../messages/kk.json";
import ru from "../../messages/ru.json";

describe("cabinet navigation", () => {
  it("highlights the section of the current page", () => {
    expect(activeSection("/ru/teacher")).toBe("home");
    expect(activeSection("/kk/teacher/")).toBe("home");
    expect(activeSection("/ru/teacher/ksp")).toBe("tools");
    expect(activeSection("/ru/teacher/tools")).toBe("tools");
    expect(activeSection("/kk/teacher/chat")).toBe("chat");
    expect(activeSection("/en/teacher/tickets")).toBe("tools");
    expect(activeSection("/ru/teacher/documents/abc")).toBe("documents");
    expect(activeSection("/ru/teacher/presentation")).toBe("presentations");
    expect(activeSection("/ru/teacher/games/rooms/abc")).toBe("games");
    expect(activeSection("/ru/teacher/library/42?q=x")).toBe("library");
    expect(activeSection("/ru/teacher/assignments/42?student=1")).toBe("assignments");
    expect(activeSection("/ru/admin/library")).toBe("admin");
    expect(activeSection("/ru/teacher/billing/pay/abc")).toBe("billing");
    expect(activeSection("/ru/teacher/unknown")).toBeNull();
    expect(activeSection("/ru/settings/security")).toBeNull();
    expect(activeSection(null)).toBeNull();
  });

  it("links every section inside the cabinet", () => {
    for (const s of CABINET_SECTIONS) expect(cabinetHref(s)).toMatch(/^\/(teacher|admin)/);
  });

  it("builds initials and credit bar safely", () => {
    expect(initials("тест", "учитель")).toBe("ТУ");
    expect(initials(" ", "")).toBe("?");
    expect(creditPercent(50, 200)).toBe(25);
    expect(creditPercent(500, 200)).toBe(100);
    expect(creditPercent(5, 0)).toBe(0);
  });

  it("has the same shell keys in every language", () => {
    const keys = (o: object): string[] =>
      Object.entries(o).flatMap(([k, v]) => (v && typeof v === "object" ? keys(v).map((x) => `${k}.${x}`) : [k])).sort();
    expect(keys(kk.shell)).toEqual(keys(ru.shell));
    expect(keys(en.shell)).toEqual(keys(ru.shell));
  });
});
