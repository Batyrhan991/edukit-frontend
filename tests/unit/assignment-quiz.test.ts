import { describe, expect, it } from "vitest";
import { blankQuestion, fromQuiz, rightColumn, toAnswers, totalPoints } from "@/lib/assignment-quiz";
import type { QuizDocument } from "@/lib/quiz";

describe("assignment quiz", () => {
  it("turns a ready AI test into questions with numeric points and key", () => {
    const quiz = {
      questions: [{ number: "1", type: "single", text: "2 + 2?", options: ["3", "4"], correct: ["1"], answer: "", pairs: [], points: "2", explanation: "Сложение" }],
    } as unknown as QuizDocument;
    expect(fromQuiz(quiz)).toEqual([{ type: "single", text: "2 + 2?", points: 2, options: ["3", "4"], correct: [1], answer: "", pairs: [] }]);
  });

  it("keeps the text and points when the type changes and starts with a valid shape", () => {
    expect(blankQuestion("matching", "Соедините", 3)).toMatchObject({ text: "Соедините", points: 3, options: [], correct: [], pairs: [{ left: "", right: "" }, { left: "", right: "" }] });
    expect(blankQuestion("true_false").answer).toBe("true");
    expect(totalPoints([blankQuestion("open", "", 3), blankQuestion("fill")])).toBe(4);
  });

  it("gives every question an answer and sorts the right column like the server", () => {
    expect(toAnswers([], 2)).toEqual([{ choices: [], texts: [] }, { choices: [], texts: [] }]);
    expect(toAnswers([{ choices: ["1", -1], texts: [] }], 1)).toEqual([{ choices: [1, -1], texts: [] }]);
    const pairs = [{ left: "кот", right: "зверь" }, { left: "10", right: "Ёж" }, { left: "окунь", right: "рыба" }, { left: "пёс", right: "зверь" }];
    expect(rightColumn({ ...blankQuestion("matching"), pairs })).toEqual(["Ёж", "зверь", "рыба"]);
  });
});
