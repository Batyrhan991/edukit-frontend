import { describe, expect, it } from "vitest";
import {
  clockOffset,
  dateInputValue,
  HOMEWORK_TYPES,
  homeworkDeadline,
  boardColumns,
  crosswordCells,
  teamStandings,
  definitionFromDraft,
  draftFromDefinition,
  emptyQuestion,
  hasErrors,
  joinUrl,
  nicknameError,
  secondsLeft,
  toggleChoice,
  validateDraft,
  wheelAngle,
  type GameDraft,
} from "@/lib/games";
import { validateGameAiForm } from "@/components/games/game-ai";
import en from "../../messages/en.json";
import kk from "../../messages/kk.json";
import ru from "../../messages/ru.json";

const q = (text: string, options: string[], correct: number[]) => ({ ...emptyQuestion(), text, options, correct });

describe("quiz draft", () => {
  it("drops trailing empty options and remaps correct answers", () => {
    const draft: GameDraft = { type: "quiz", title: "Дроби", questions: [q(" 1/2 + 1/2? ", ["1", " 2 ", "", ""], [0])] };
    expect(definitionFromDraft(draft).questions[0]).toEqual({ text: "1/2 + 1/2?", options: ["1", "2"], correct: [0], timeLimit: 20, points: 1000 });
  });

  it("keeps an empty option in the middle so the error is visible", () => {
    const draft: GameDraft = { type: "quiz", title: "Т", questions: [q("?", ["a", "", "c"], [2])] };
    expect(definitionFromDraft(draft).questions[0]).toMatchObject({ options: ["a", "", "c"] });
    expect(validateDraft(draft).questions[0]).toContain("options");
  });

  it("reports the same problems the server rejects", () => {
    const result = validateDraft({
      type: "quiz",
      title: " ",
      questions: [q("", ["a", "b"], [0]), q("?", ["a"], [0]), q("?", ["Да", "да"], [0]), q("?", ["a", "b"], []), q("?", ["a", "b"], [0, 1])],
    });
    expect(result.form).toEqual(["title"]);
    expect(result.questions[0]).toEqual(["text"]);
    expect(result.questions[1]).toEqual(["options"]);
    expect(result.questions[2]).toEqual(["duplicate"]);
    expect(result.questions[3]).toEqual(["correct"]);
    expect(result.questions[4]).toEqual(["allCorrect"]);
    expect(hasErrors(validateDraft({ type: "quiz", title: "Ок", questions: [q("2+2?", ["3", "4"], [1])] }))).toBe(false);
  });

  it("restores a draft from server data with defaults", () => {
    const draft = draftFromDefinition("quiz", "Игра", { questions: [{ text: "?", options: ["a", "b"], correct: [1], timeLimit: 0, points: 500 }] });
    expect(draft.questions[0]).toMatchObject({ text: "?", options: ["a", "b"], correct: [1], timeLimit: 0, points: 500 });
    expect(draftFromDefinition("quiz", "Пусто", null).questions).toHaveLength(1);
  });
});

describe("word games draft (ADR-0072)", () => {
  const draft = (type: GameDraft["type"], patch: Partial<ReturnType<typeof emptyQuestion>>): GameDraft => ({ type, title: "Игра", questions: [{ ...emptyQuestion(type), ...patch }] });

  it("sends only the fields of its own game", () => {
    expect(definitionFromDraft(draft("truefalse", { text: " Вода — жидкость ", answer: false })).questions[0]).toEqual({ text: "Вода — жидкость", answer: false, timeLimit: 20, points: 1000 });
    expect(definitionFromDraft(draft("gaps", { text: "Столица — ___", answers: [" Астана ", "Astana", ""] })).questions[0]).toMatchObject({ answers: ["Астана", "Astana"] });
    expect(definitionFromDraft(draft("matching", { text: "Соедините", pairs: [{ left: "a", right: "1" }, { left: " b ", right: "2" }, { left: "", right: "" }] })).questions[0]).toMatchObject({
      pairs: [{ left: "a", right: "1" }, { left: "b", right: "2" }],
    });
  });

  it("checks gaps and pairs like the server", () => {
    expect(validateDraft(draft("gaps", { text: "Без пропуска", answers: ["а"] })).questions[0]).toEqual(["blank"]);
    expect(validateDraft(draft("gaps", { text: "___ и ___", answers: ["а"] })).questions[0]).toEqual(["blank"]);
    expect(validateDraft(draft("gaps", { text: "Ответ: ___", answers: [""] })).questions[0]).toEqual(["answers"]);
    expect(validateDraft(draft("gaps", { text: "Ответ: ___", answers: ["Ёж", "еж"] })).questions[0]).toEqual(["duplicate"]);
    expect(validateDraft(draft("matching", { text: "?", pairs: [{ left: "a", right: "1" }] })).questions[0]).toEqual(["pairs"]);
    expect(validateDraft(draft("matching", { text: "?", pairs: [{ left: "a", right: "x" }, { left: "b", right: "X" }] })).questions[0]).toEqual(["duplicate"]);
    expect(hasErrors(validateDraft(draft("truefalse", { text: "Земля круглая" })))).toBe(false);
  });

  it("handles sequence and sorting (ADR-0073)", () => {
    expect(definitionFromDraft(draft("sequence", { text: "По порядку", items: ["Раз", " Два ", "Три", ""] })).questions[0]).toMatchObject({ items: ["Раз", "Два", "Три"] });
    expect(validateDraft(draft("sequence", { text: "?", items: ["Раз", "Два"] })).questions[0]).toEqual(["sequenceItems"]);
    expect(validateDraft(draft("sequence", { text: "?", items: ["Раз", "раз", "Два"] })).questions[0]).toEqual(["duplicate"]);
    const sorting = draft("sorting", { text: "По группам", categories: ["Звери", "Птицы", ""], sortItems: [{ text: "Кошка", category: 0 }, { text: "Орёл", category: 1 }, { text: "", category: 0 }] });
    expect(definitionFromDraft(sorting).questions[0]).toMatchObject({ categories: ["Звери", "Птицы"], items: [{ text: "Кошка", category: 0 }, { text: "Орёл", category: 1 }] });
    expect(hasErrors(validateDraft(sorting))).toBe(false);
    expect(validateDraft(draft("sorting", { text: "?", categories: ["Одна"], sortItems: [{ text: "a", category: 0 }, { text: "b", category: 0 }] })).questions[0]).toEqual(["categories"]);
    // Сохранённая игра: порядок показа и ключ → пункты в верном порядке / с группами.
    expect(draftFromDefinition("sequence", "И", { questions: [{ text: "?", items: ["B", "C", "A"], order: [2, 0, 1] }] }).questions[0].items).toEqual(["A", "B", "C"]);
    expect(draftFromDefinition("sorting", "И", { questions: [{ text: "?", categories: ["X", "Y"], items: ["a", "b"], groups: [1, 0] }] }).questions[0].sortItems).toEqual([
      { text: "a", category: 1 },
      { text: "b", category: 0 },
    ]);
  });

  it("handles flashcards, memory and word guess (ADR-0074)", () => {
    expect(definitionFromDraft(draft("flashcards", { text: "Столица?", answers: ["Астана", ""] })).questions[0]).toMatchObject({ answers: ["Астана"] });
    expect(hasErrors(validateDraft(draft("flashcards", { text: "Столица без пропуска?", answers: ["Астана"] })))).toBe(false);
    const pairs = Array.from({ length: 7 }, (_, i) => ({ left: `L${i}`, right: `R${i}` }));
    expect(hasErrors(validateDraft(draft("memory", { text: "Пары", pairs })))).toBe(false);
    expect(validateDraft(draft("matching", { text: "Пары", pairs })).questions[0]).toEqual(["pairs"]);
    expect(definitionFromDraft(draft("wordguess", { text: "Животное", word: " Кот ", maxMistakes: 5 })).questions[0]).toEqual({ text: "Животное", word: "Кот", maxMistakes: 5, timeLimit: 20, points: 1000 });
    expect(validateDraft(draft("wordguess", { text: "?", word: "123" })).questions[0]).toEqual(["word"]);
    // Память хранит перемешанные карточки — пары собираются по номеру пары.
    const restored = draftFromDefinition("memory", "И", { questions: [{ text: "?", cards: [{ text: "4", pair: 0 }, { text: "3 + 3", pair: 1 }, { text: "2 + 2", pair: 0 }, { text: "6", pair: 1 }] }] });
    expect(restored.questions[0].pairs).toEqual([{ left: "4", right: "2 + 2" }, { left: "3 + 3", right: "6" }]);
    expect(draftFromDefinition("wordguess", "И", { questions: [{ text: "?", word: "Кот", maxMistakes: 4 }] }).questions[0]).toMatchObject({ word: "Кот", maxMistakes: 4 });
  });

  it("handles crossword words and the crossing letters (ADR-0075)", () => {
    const cw = draft("crossword", { text: "Животные", clueWords: [{ word: " кот ", clue: "Мурлыка" }, { word: "ток", clue: "Электрический" }, { word: "", clue: "" }] });
    expect(definitionFromDraft(cw).questions[0]).toMatchObject({ words: [{ word: "кот", clue: "Мурлыка" }, { word: "ток", clue: "Электрический" }] });
    expect(hasErrors(validateDraft(cw))).toBe(false);
    expect(validateDraft(draft("crossword", { text: "?", clueWords: [{ word: "кот 1", clue: "?" }, { word: "ёж", clue: "?" }] })).questions[0]).toEqual(["crosswordWords"]);
    expect(validateDraft(draft("crossword", { text: "?", clueWords: [{ word: "кот", clue: "a" }, { word: "КОТ", clue: "b" }] })).questions[0]).toEqual(["duplicate"]);
    expect(draftFromDefinition("crossword", "И", { questions: [{ text: "?", words: [{ word: "КОТ", clue: "a", row: 0, col: 0 }] }] }).questions[0].clueWords).toEqual([{ word: "КОТ", clue: "a" }]);

    // КОТ по горизонтали и ТОК по вертикали через «Т»: общая клетка, конфликт — если буквы разные.
    const entries = [
      { number: 1, across: true, row: 0, col: 0, length: 3, clue: "" },
      { number: 2, across: false, row: 0, col: 2, length: 3, clue: "" },
    ];
    const ok = crosswordCells(entries, ["кот", "ток"]);
    expect(ok.letters.get("0:2")).toBe("Т");
    expect(ok.letters.size).toBe(5);
    expect(ok.conflicts.size).toBe(0);
    expect(crosswordCells(entries, ["кот", "лук"]).conflicts.has("0:2")).toBe(true);
  });

  it("restores matching pairs from the stored lefts, rights and match", () => {
    const restored = draftFromDefinition("matching", "Игра", { questions: [{ text: "?", lefts: ["a", "b"], rights: ["2", "1"], match: [1, 0] }] });
    expect(restored.questions[0].pairs).toEqual([{ left: "a", right: "1" }, { left: "b", right: "2" }]);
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

  it("orders teams by score, ties by number (ADR-0076)", () => {
    expect(teamStandings([{ index: 0, score: 500, members: 2 }, { index: 1, score: 900, members: 1 }, { index: 2, score: 500, members: 3 }]).map((t) => t.index)).toEqual([1, 0, 2]);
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

describe("jeopardy (ADR-0077)", () => {
  it("stores the category, defaults the value to 100 and checks the category", () => {
    const question = { ...emptyQuestion("jeopardy"), text: "2 + 2?", options: ["3", "4"], correct: [1], category: " Математика " };
    expect(question.points).toBe(100);
    const draft: GameDraft = { type: "jeopardy", title: "Своя игра", questions: [question] };
    expect(definitionFromDraft(draft).questions[0]).toMatchObject({ category: "Математика", points: 100, correct: [1] });
    expect(hasErrors(validateDraft(draft))).toBe(false);
    expect(validateDraft({ ...draft, questions: [{ ...question, category: " " }] }).questions[0]).toEqual(["category"]);
    expect(draftFromDefinition("jeopardy", "И", { questions: [{ text: "?", options: ["a", "b"], correct: [0], category: "Тема", points: 300 }] }).questions[0]).toMatchObject({ category: "Тема", points: 300 });
  });

  it("groups board cells by category in order of appearance, sorted by value", () => {
    const columns = boardColumns([
      { index: 0, category: "Б", value: 300, played: false },
      { index: 1, category: "А", value: 200, played: true },
      { index: 2, category: "Б", value: 100, played: false },
    ]);
    expect(columns.map((c) => c.category)).toEqual(["Б", "А"]);
    expect(columns[0].cells.map((c) => c.index)).toEqual([2, 0]);
  });
});

describe("wheel of fortune (ADR-0078)", () => {
  it("puts the middle of the chosen sector under the top pointer and always spins forward", () => {
    // 4 сектора по 90°: середина второго (45°…) — на 135°, значит колесо повёрнуто на −135 ≡ 225.
    expect(wheelAngle(0, 1, 4)).toBe(225);
    const next = wheelAngle(225, 3, 4, 4);
    expect(next).toBeGreaterThan(225 + 4 * 360 - 1);
    expect((((next % 360) + 360) % 360)).toBe(45); // −315 ≡ 45
    expect(wheelAngle(100, -1, 4, 4)).toBe(100);
  });
});

describe("quest (ADR-0079)", () => {
  const station = (task: string, answers: string, hint = "") => ({ task, answers, hint });

  it("splits answers by «;», drops an empty hint and trailing empty stations", () => {
    const question = { ...emptyQuestion("quest"), text: "Путь", stations: [station(" Столица? ", "Астана; Нур-Султан ", " На «А» "), station("2 + 2", "4"), station("", "")] };
    const draft: GameDraft = { type: "quest", title: "Квест", questions: [question] };
    expect(definitionFromDraft(draft).questions[0]).toMatchObject({
      stations: [{ task: "Столица?", answers: ["Астана", "Нур-Султан"], hint: "На «А»" }, { task: "2 + 2", answers: ["4"] }],
    });
    expect(hasErrors(validateDraft(draft))).toBe(false);
    expect(validateDraft({ ...draft, questions: [{ ...question, stations: [station("Одна", "да")] }] }).questions[0]).toEqual(["stations"]);
    expect(validateDraft({ ...draft, questions: [{ ...question, stations: [station("А", "да; ДА"), station("Б", "нет")] }] }).questions[0]).toEqual(["duplicate"]);
    const restored = draftFromDefinition("quest", "К", { questions: [{ text: "?", stations: [{ task: "a", answers: ["x", "y"] }] }] });
    expect(restored.questions[0].stations).toEqual([{ task: "a", answers: "x; y", hint: "" }]);
  });
});

describe("game with AI form (ADR-0080)", () => {
  const form = { type: "quiz" as const, subject: "География", grade: "5", topic: "Реки", count: "8", notes: "", language: "ru" as const };
  it("needs subject, grade, topic and 1–20 questions", () => {
    expect(validateGameAiForm(form)).toEqual({});
    expect(validateGameAiForm({ ...form, topic: " ", count: "21" })).toEqual({ topic: "required", questionCount: "out_of_range" });
    expect(validateGameAiForm({ ...form, count: "0" }).questionCount).toBe("out_of_range");
  });
});

describe("homework (ADR-0081)", () => {
  it("ends the chosen day by the browser clock and rejects bad dates", () => {
    const iso = homeworkDeadline("2026-12-10");
    expect(iso).not.toBeNull();
    const end = new Date(iso!);
    expect(dateInputValue(end)).toBe("2026-12-10");
    expect([end.getHours(), end.getMinutes()]).toEqual([23, 59]);
    expect(homeworkDeadline("")).toBeNull();
    expect(homeworkDeadline("10.12.2026")).toBeNull();
  });

  it("leaves out games that need the teacher at the board", () => {
    expect(HOMEWORK_TYPES).not.toContain("wheel");
    expect(HOMEWORK_TYPES).not.toContain("jeopardy");
    expect(HOMEWORK_TYPES).toContain("quest");
  });
});
