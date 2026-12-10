import { describe, expect, it } from "vitest";
import { lessonAt, nextBell, periodPreset, renumber, schoolYear } from "@/lib/schedule";

describe("расписание: заготовки периодов", () => {
  const name = (n: number) => `${n}`;

  it("четверти, триместры и полугодия идут подряд и не пересекаются", () => {
    for (const kind of ["quarters", "trimesters", "semesters"] as const) {
      const rows = periodPreset(kind, 2026, name);
      expect(rows.length).toBe({ quarters: 4, trimesters: 3, semesters: 2 }[kind]);
      expect(rows[0].startsOn).toBe("2026-09-01");
      expect(rows.at(-1)?.endsOn).toBe("2027-05-25");
      rows.forEach((r, i) => {
        expect(r.startsOn < r.endsOn).toBe(true);
        if (i > 0) expect(rows[i - 1].endsOn < r.startsOn).toBe(true);
      });
    }
  });

  it("конец февраля учитывает високосный год", () => {
    expect(periodPreset("trimesters", 2027, name)[1].endsOn).toBe("2028-02-29");
    expect(periodPreset("trimesters", 2026, name)[1].endsOn).toBe("2027-02-28");
  });

  it("учебный год начинается в сентябре", () => {
    expect(schoolYear(new Date(2026, 8, 1))).toBe(2026);
    expect(schoolYear(new Date(2027, 4, 20))).toBe(2026);
  });
});

describe("расписание: звонки и сетка", () => {
  it("следующий урок — через 10 минут перемены, 45 минут", () => {
    expect(nextBell([], 1)).toEqual({ shift: 1, number: 1, startsAt: "08:00", endsAt: "08:45" });
    expect(nextBell([], 2).startsAt).toBe("13:30");
    expect(nextBell([{ shift: 1, number: 1, startsAt: "08:00", endsAt: "08:45" }], 1)).toEqual({ shift: 1, number: 2, startsAt: "08:55", endsAt: "09:40" });
  });

  it("после удаления номера уроков идут без дыр в каждой смене", () => {
    const rows = renumber([
      { shift: 1, number: 2, startsAt: "08:55", endsAt: "09:40" },
      { shift: 2, number: 3, startsAt: "15:00", endsAt: "15:45" },
    ]);
    expect(rows.map((r) => `${r.shift}.${r.number}`)).toEqual(["1.1", "2.1"]);
  });

  it("урок находится по дню и номеру (числа могут прийти строками)", () => {
    const lessons = [{ id: "a", day: "2", number: 3 }, { id: "b", day: 2, number: "4" }];
    expect(lessonAt(lessons, 2, 3).map((l) => l.id)).toEqual(["a"]);
    expect(lessonAt(lessons, 1, 3)).toEqual([]);
  });
});
