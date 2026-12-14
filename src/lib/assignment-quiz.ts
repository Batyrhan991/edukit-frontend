import type { Schemas } from "./api/browser";
import type { QuizDocument, QuizType } from "./quiz";

/** Тест в задании (ADR-0091). Числа из API приходят как `number | string` — здесь они уже числа. */
export type Question = { type: QuizType; text: string; points: number; options: string[]; correct: number[]; answer: string; pairs: { left: string; right: string }[] };
export type Answer = { choices: number[]; texts: string[] };

export const MAX_QUESTIONS = 50;
export const MAX_OPTIONS = 8;

export const EMPTY_ANSWER: Answer = { choices: [], texts: [] };

/** Пустой вопрос выбранного вида; текст и баллы сохраняются при смене вида. */
export function blankQuestion(type: QuizType, text = "", points = 1): Question {
  return {
    type,
    text,
    points,
    options: type === "single" || type === "multiple" ? ["", ""] : [],
    correct: type === "single" ? [0] : [],
    answer: type === "true_false" ? "true" : "",
    pairs: type === "matching" ? [{ left: "", right: "" }, { left: "", right: "" }] : [],
  };
}

type ApiQuestion = Pick<Schemas["Question"], "type" | "text" | "points" | "options" | "correct" | "answer" | "pairs">;

export function toQuestion(q: ApiQuestion): Question {
  return { type: q.type as QuizType, text: q.text, points: Number(q.points), options: q.options, correct: q.correct.map(Number), answer: q.answer, pairs: q.pairs.map((p) => ({ left: p.left, right: p.right })) };
}

/** Готовый AI-тест → вопросы задания; пояснения и цели остаются в исходном тесте. */
export const fromQuiz = (quiz: QuizDocument): Question[] => quiz.questions.map(toQuestion);

/** Ответы по числу вопросов: у ещё не начатой работы сервер отдаёт пустой список. */
export function toAnswers(answers: readonly { choices: readonly (number | string)[]; texts: readonly string[] }[], count: number): Answer[] {
  return Array.from({ length: count }, (_, i) => (answers[i] ? { choices: answers[i].choices.map(Number), texts: [...answers[i].texts] } : EMPTY_ANSWER));
}

/** Правая колонка соответствия — как её видит ученик: сервер сортирует по кодам символов (порядок UTF-16, как и здесь). */
export const rightColumn = (q: Question): string[] => [...new Set(q.pairs.map((p) => p.right))].sort();

export const totalPoints = (questions: readonly Question[]): number => questions.reduce((sum, q) => sum + q.points, 0);

/** Открытые ответы оценивает человек. */
export const isManual = (type: string): boolean => type === "open" || type === "extended";
