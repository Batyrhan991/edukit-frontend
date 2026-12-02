/**
 * Игры (этап 06, ADR-0070): черновик викторины, проверка как на сервере, таймер по серверному времени,
 * токен участника. Источник правды — API: здесь только удобство и подсказки до отправки.
 */

export const QUIZ_LIMITS = {
  maxQuestions: 100,
  maxText: 500,
  maxOption: 200,
  minOptions: 2,
  maxOptions: 6,
  maxTitle: 200,
  maxNickname: 20,
  timeLimits: [0, 10, 20, 30, 60, 90, 120] as const,
  points: [0, 500, 1000, 2000] as const,
} as const;

export type QuizQuestionDraft = { text: string; options: string[]; correct: number[]; timeLimit: number; points: number };

export type QuizDraft = { title: string; questions: QuizQuestionDraft[] };

export function emptyQuestion(): QuizQuestionDraft {
  return { text: "", options: ["", "", "", ""], correct: [0], timeLimit: 20, points: 1000 };
}

/** Данные игры с сервера → черновик (неизвестные поля отбрасываются, значения по умолчанию — как на сервере). */
export function draftFromDefinition(title: string, definition: unknown): QuizDraft {
  const raw = (definition as { questions?: unknown[] } | null)?.questions;
  const questions = Array.isArray(raw)
    ? raw.map((q) => {
        const item = (q ?? {}) as Record<string, unknown>;
        return {
          text: typeof item.text === "string" ? item.text : "",
          options: Array.isArray(item.options) ? item.options.map((o) => (typeof o === "string" ? o : "")) : ["", ""],
          correct: Array.isArray(item.correct) ? item.correct.filter((c): c is number => typeof c === "number") : [0],
          timeLimit: typeof item.timeLimit === "number" ? item.timeLimit : 20,
          points: typeof item.points === "number" ? item.points : 1000,
        };
      })
    : [];
  return { title, questions: questions.length > 0 ? questions : [emptyQuestion()] };
}

/** Черновик → тело definition для API: пустые варианты в конце не отправляются, номера верных пересчитываются. */
export function definitionFromDraft(draft: QuizDraft) {
  return {
    questions: draft.questions.map((q) => {
      const keep = q.options.map((o, i) => ({ o: o.trim(), i })).filter((x, idx, all) => x.o !== "" || all.slice(idx).some((y) => y.o !== ""));
      const map = new Map(keep.map((x, j) => [x.i, j]));
      return {
        text: q.text.trim(),
        options: keep.map((x) => x.o),
        correct: q.correct.filter((c) => map.has(c)).map((c) => map.get(c)!).sort((a, b) => a - b),
        timeLimit: q.timeLimit,
        points: q.points,
      };
    }),
  };
}

export type DraftError = "title" | "noQuestions" | "tooMany" | "text" | "options" | "duplicate" | "correct" | "allCorrect";

/** Ошибки черновика: общие и по номеру вопроса. Пусто — можно сохранять. */
export function validateDraft(draft: QuizDraft): { form: DraftError[]; questions: Record<number, DraftError[]> } {
  const form: DraftError[] = [];
  if (draft.title.trim() === "" || draft.title.trim().length > QUIZ_LIMITS.maxTitle) form.push("title");
  if (draft.questions.length === 0) form.push("noQuestions");
  if (draft.questions.length > QUIZ_LIMITS.maxQuestions) form.push("tooMany");
  const questions: Record<number, DraftError[]> = {};
  definitionFromDraft(draft).questions.forEach((q, i) => {
    const errors: DraftError[] = [];
    if (q.text === "" || q.text.length > QUIZ_LIMITS.maxText) errors.push("text");
    if (q.options.length < QUIZ_LIMITS.minOptions || q.options.length > QUIZ_LIMITS.maxOptions || q.options.some((o) => o === "" || o.length > QUIZ_LIMITS.maxOption)) {
      errors.push("options");
    } else if (new Set(q.options.map((o) => o.toLocaleLowerCase())).size !== q.options.length) {
      errors.push("duplicate");
    }
    if (q.correct.length === 0) errors.push("correct");
    else if (q.options.length >= QUIZ_LIMITS.minOptions && q.correct.length >= q.options.length) errors.push("allCorrect");
    if (errors.length > 0) questions[i] = errors;
  });
  return { form, questions };
}

export function hasErrors(result: ReturnType<typeof validateDraft>): boolean {
  return result.form.length > 0 || Object.keys(result.questions).length > 0;
}

// ---------- Комната ----------

export type GameQuestion = { text: string; options: string[]; multiple: boolean; timeLimit: number; points: number };
export type GameLeader = { rank: number; nickname: string; score: number };
export type GameParticipant = { id: string; nickname: string; score: number; answered: boolean; kicked: boolean; registered: boolean };

export type HostState = {
  id: string;
  gameId: string;
  title: string;
  type: string;
  pin: string;
  state: "lobby" | "running" | "paused" | "finished";
  phase: "question" | "reveal";
  revision: number;
  serverTime: string;
  questionIndex: number;
  questionCount: number;
  guestsAllowed: boolean;
  speedBonus: boolean;
  locked: boolean;
  question: GameQuestion | null;
  key: { correct: number[] } | null;
  deadline: string | null;
  pausedRemainingMs: number | null;
  answeredCount: number;
  tally: number[] | null;
  participants: GameParticipant[];
  leaderboard: GameLeader[];
};

export type PlayerState = {
  sessionId: string;
  title: string;
  state: HostState["state"];
  phase: HostState["phase"];
  revision: number;
  serverTime: string;
  questionIndex: number;
  questionCount: number;
  question: GameQuestion | null;
  key: { correct: number[] } | null;
  deadline: string | null;
  pausedRemainingMs: number | null;
  myAnswer: number[] | null;
  myResult: { correct: boolean; points: number } | null;
  nickname: string;
  score: number;
  rank: number;
  participantCount: number;
  leaderboard: GameLeader[];
};

/** Разница часов «сервер − браузер»: таймер считается по серверному времени, даже если часы компьютера сбиты. */
export function clockOffset(serverTime: string, receivedAt: number): number {
  const server = Date.parse(serverTime);
  return Number.isFinite(server) ? server - receivedAt : 0;
}

/** Сколько целых секунд осталось до дедлайна (не меньше 0); без дедлайна — null. */
export function secondsLeft(deadline: string | null, now: number, offset: number): number | null {
  if (!deadline) return null;
  const end = Date.parse(deadline);
  if (!Number.isFinite(end)) return null;
  return Math.max(0, Math.ceil((end - (now + offset)) / 1000));
}

/** Ник: 1–20 символов; телефоны, ИИН и почта не допускаются (сервер проверяет строже). */
export function nicknameError(value: string): "required" | "tooLong" | "personal" | null {
  const v = value.trim();
  if (v === "") return "required";
  if (v.length > QUIZ_LIMITS.maxNickname) return "tooLong";
  if (/\d{6,}|\d[\d\s()-]{8,}\d|@/.test(v)) return "personal";
  return null;
}

export const PIN_PATTERN = /^\d{6}$/;

/** Ссылка входа для QR и копирования. */
export function joinUrl(origin: string, locale: string, pin: string): string {
  return `${origin}/${locale}/play?pin=${encodeURIComponent(pin)}`;
}

const TOKEN_KEY = "edukit.game.";

/**
 * Токен участника — в sessionStorage вкладки: переживает перезагрузку страницы и обрыв сети, но не остаётся на общем
 * компьютере после закрытия вкладки (ТЗ: не хранить чужие данные на общих устройствах).
 */
export function saveToken(sessionId: string, token: string) {
  try {
    sessionStorage.setItem(TOKEN_KEY + sessionId, token);
  } catch {
    /* хранилище недоступно — участник войдёт по PIN заново */
  }
}

export function loadToken(sessionId: string): string | null {
  try {
    return sessionStorage.getItem(TOKEN_KEY + sessionId);
  } catch {
    return null;
  }
}

export function forgetToken(sessionId: string) {
  try {
    sessionStorage.removeItem(TOKEN_KEY + sessionId);
  } catch {
    /* нечего удалять */
  }
}

/** Выбор варианта: в вопросе с одним верным — замена, с несколькими — переключение. */
export function toggleChoice(chosen: number[], index: number, multiple: boolean): number[] {
  if (!multiple) return [index];
  return chosen.includes(index) ? chosen.filter((c) => c !== index) : [...chosen, index].sort((a, b) => a - b);
}
