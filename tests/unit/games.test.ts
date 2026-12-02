import { describe, expect, it } from "vitest";
import {
  clockOffset,
  definitionFromDraft,
  draftFromDefinition,
  emptyQuestion,
  hasErrors,
  joinUrl,
  nicknameError,
  secondsLeft,
  toggleChoice,
  validateDraft,
  type QuizDraft,
} from "@/lib/games";
import en from "../../messages/en.json";
import kk from "../../messages/kk.json";
import ru from "../../messages/ru.json";

const q = (text: string, options: string[], correct: number[]) => ({ ...emptyQuestion(), text, options, correct });

describe("quiz draft", () => {
  it("drops trailing empty options and remaps correct answers", () => {
    const draft: QuizDraft = { title: "Дроби", questions: [q(" 1/2 + 1/2? ", ["1", " 2 ", "", ""], [0])] };
    expect(definitionFromDraft(draft).questions[0]).toEqual({ text: "1/2 + 1/2?", options: ["1", "2"], correct: [0], timeLimit: 20, points: 1000 });
  });

  it("keeps an empty option in the middle so the error is visible", () => {
    const draft: QuizDraft = { title: "Т", questions: [q("?", ["a", "", "c"], [2])] };
    expect(definitionFromDraft(draft).questions[0].options).toEqual(["a", "", "c"]);
    expect(validateDraft(draft).questions[0]).toContain("options");
  });

  it("reports the same problems the server rejects", () => {
    const result = validateDraft({
      title: " ",
      questions: [q("", ["a", "b"], [0]), q("?", ["a"], [0]), q("?", ["Да", "да"], [0]), q("?", ["a", "b"], []), q("?", ["a", "b"], [0, 1])],
    });
    expect(result.form).toEqual(["title"]);
    expect(result.questions[0]).toEqual(["text"]);
    expect(result.questions[1]).toEqual(["options"]);
    expect(result.questions[2]).toEqual(["duplicate"]);
    expect(result.questions[3]).toEqual(["correct"]);
    expect(result.questions[4]).toEqual(["allCorrect"]);
    expect(hasErrors(validateDraft({ title: "Ок", questions: [q("2+2?", ["3", "4"], [1])] }))).toBe(false);
  });

  it("restores a draft from server data with defaults", () => {
    const draft = draftFromDefinition("Игра", { questions: [{ text: "?", options: ["a", "b"], correct: [1], timeLimit: 0, points: 500 }] });
    expect(draft.questions[0]).toEqual({ text: "?", options: ["a", "b"], correct: [1], timeLimit: 0, points: 500 });
    expect(draftFromDefinition("Пусто", null).questions).toHaveLength(1);
  });
});

describe("room helpers", () => {
  it("counts the timer by server time even if the device clock is wrong", () => {
    const received = Date.parse("2026-12-03T10:00:00Z");
    const offset = clockOffset("2026-12-03T10:00:30Z", received); // часы устройства отстают на 30 с
    expect(offset).toBe(30_000);
    expect(secondsLeft("2026-12-03T10:00:50Z", received, offset)).toBe(20);
    expect(secondsLeft("2026-12-03T10:00:10Z", received, offset)).toBe(0);
    expect(secondsLeft(null, received, offset)).toBeNull();
  });

  it("toggles choices for single and multiple questions", () => {
    expect(toggleChoice([1], 2, false)).toEqual([2]);
    expect(toggleChoice([2], 0, true)).toEqual([0, 2]);
    expect(toggleChoice([0, 2], 2, true)).toEqual([0]);
  });

  it("checks nicknames before sending", () => {
    expect(nicknameError("  ")).toBe("required");
    expect(nicknameError("Сокол")).toBeNull();
    expect(nicknameError("a".repeat(21))).toBe("tooLong");
    expect(nicknameError("+7 701 123 45 67")).toBe("personal");
    expect(nicknameError("040512345678")).toBe("personal");
    expect(nicknameError("me@mail.kz")).toBe("personal");
  });

  it("builds the join link for the QR code", () => {
    expect(joinUrl("https://edukit.test", "kk", "123456")).toBe("https://edukit.test/kk/play?pin=123456");
  });

  it("has the same game texts in every language", () => {
    const keys = (o: object): string[] =>
      Object.entries(o).flatMap(([k, v]) => (v && typeof v === "object" ? keys(v).map((x) => `${k}.${x}`) : [k])).sort();
    expect(keys(kk.games)).toEqual(keys(ru.games));
    expect(keys(en.games)).toEqual(keys(ru.games));
  });
});
