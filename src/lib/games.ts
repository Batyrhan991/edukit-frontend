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

/** Игры с готовым движком на сервере (ADR-0070, ADR-0072–0074). */

/** Игры из нескольких ходов: ученик присылает ходы (`/moves`), ответ засчитывает сервер (ADR-0074). */
export const STEP_GAMES: readonly GameType[] = ["memory", "wordguess", "crossword", "quest"];
export const GAME_TYPES = ["quiz", "truefalse", "gaps", "matching", "sequence", "sorting", "flashcards", "memory", "wordguess", "crossword", "jeopardy", "wheel", "quest"] as const;
export type GameType = (typeof GAME_TYPES)[number];

export function isGameType(value: unknown): value is GameType {
  return typeof value === "string" && (GAME_TYPES as readonly string[]).includes(value);
}

/** Пропуск в тексте «Пропусков» — ровно один. */
export const BLANK = "___";

/**
 * Вопрос черновика: общие поля и поля всех игр — каждая игра использует свои (викторина — options/correct,
 * правда/ложь — answer, пропуски — answers, соответствия — pairs, последовательность — items в верном порядке,
 * сортировка — categories и sortItems, карточки — answers, память — pairs, угадай слово — word и maxMistakes).
 * Один вид вопроса проще, чем девять.
 */
export type QuestionDraft = {
  text: string;
  timeLimit: number;
  points: number;
  options: string[];
  correct: number[];
  answer: boolean;
  answers: string[];
  pairs: { left: string; right: string }[];
  items: string[];
  categories: string[];
  sortItems: { text: string; category: number }[];
  word: string;
  maxMistakes: number;
  clueWords: { word: string; clue: string }[];
  category: string;
  /** Квест (ADR-0079): станции; верные ответы — через «;». */
  stations: { task: string; answers: string; hint: string }[];
};

/**
 * Колесо удачи (ADR-0078): угол поворота, при котором середина сектора `at` из `n` встаёт под стрелку сверху.
 * Колесо всегда крутится вперёд от `from`, сделав `turns` полных оборотов; at < 0 — остаётся на месте.
 */
export function wheelAngle(from: number, at: number, n: number, turns = 0): number {
  if (at < 0) return from;
  const target = -(360 / n) * (at + 0.5);
  return from + turns * 360 + ((((target - from) % 360) + 360) % 360);
}

/** Стоимости вопроса в своей игре (ADR-0077). */
export const JEOPARDY_VALUES = [100, 200, 300, 400, 500, 1000] as const;

/** Ячейка табло своей игры: номер вопроса, тема, стоимость, сыгран ли. */
export type BoardCell = { index: number; category: string; value: number; played: boolean };

/** Табло по темам: темы в порядке появления, в каждой — ячейки по возрастанию стоимости. */
export function boardColumns(cells: BoardCell[]): { category: string; cells: BoardCell[] }[] {
  const columns = new Map<string, BoardCell[]>();
  for (const cell of cells) columns.set(cell.category, [...(columns.get(cell.category) ?? []), cell]);
  return [...columns].map(([category, list]) => ({ category, cells: [...list].sort((a, b) => a.value - b.value || a.index - b.index) }));
}

export type GameDraft = { type: GameType; title: string; questions: QuestionDraft[] };

export function emptyQuestion(type: GameType = "quiz"): QuestionDraft {
  return {
    text: type === "gaps" ? `${BLANK}` : "",
    timeLimit: 20,
    points: 1000,
    options: ["", "", "", ""],
    correct: [0],
    answer: true,
    answers: [""],
    pairs: [
      { left: "", right: "" },
      { left: "", right: "" },
      { left: "", right: "" },
    ],
    items: ["", "", ""],
    categories: ["", ""],
    sortItems: [0, 1, 0, 1].map((category) => ({ text: "", category })),
    word: "",
    maxMistakes: 6,
    clueWords: [0, 1, 2].map(() => ({ word: "", clue: "" })),
    category: "",
    stations: [0, 1, 2].map(() => ({ task: "", answers: "", hint: "" })),
    ...(type === "jeopardy" ? { points: 100 } : {}),
  };
}

const strings = (value: unknown, fallback: string[]) =>
  Array.isArray(value) ? value.map((v) => (typeof v === "string" ? v : "")) : fallback;

/** Данные игры с сервера → черновик (неизвестные поля отбрасываются, значения по умолчанию — как на сервере). */
export function draftFromDefinition(type: GameType, title: string, definition: unknown): GameDraft {
  const raw = (definition as { questions?: unknown[] } | null)?.questions;
  const questions = Array.isArray(raw)
    ? raw.map((q) => {
        const item = (q ?? {}) as Record<string, unknown>;
        const base = emptyQuestion(type);
        const lefts = strings(item.lefts, []);
        const rights = strings(item.rights, []);
        const match = Array.isArray(item.match) ? item.match : [];
        const shown = strings(item.items, []);
        const order = Array.isArray(item.order) ? item.order : shown.map((_, i) => i);
        const groups = Array.isArray(item.groups) ? item.groups : [];
        // Память хранит перемешанные карточки { text, pair } — пары собираются обратно по номеру пары.
        const cards = Array.isArray(item.cards) ? (item.cards as { text?: unknown; pair?: unknown }[]) : [];
        const memoryPairs = [...new Set(cards.map((c) => c.pair))].map((pair) => {
          const two = cards.filter((c) => c.pair === pair).map((c) => (typeof c.text === "string" ? c.text : ""));
          return { left: two[0] ?? "", right: two[1] ?? "" };
        });
        return {
          ...base,
          text: typeof item.text === "string" ? item.text : "",
          timeLimit: typeof item.timeLimit === "number" ? item.timeLimit : base.timeLimit,
          points: typeof item.points === "number" ? item.points : base.points,
          options: strings(item.options, ["", ""]),
          correct: Array.isArray(item.correct) ? item.correct.filter((c): c is number => typeof c === "number") : [0],
          answer: item.answer !== false,
          answers: strings(item.answers, [""]),
          pairs: lefts.length > 0 ? lefts.map((left, i) => ({ left, right: rights[typeof match[i] === "number" ? match[i] : i] ?? "" })) : memoryPairs.length > 0 ? memoryPairs : base.pairs,
          items: type === "sequence" && shown.length > 0 ? order.map((o) => shown[typeof o === "number" ? o : 0] ?? "") : base.items,
          categories: strings(item.categories, base.categories),
          sortItems: type === "sorting" && shown.length > 0 ? shown.map((text, i) => ({ text, category: typeof groups[i] === "number" ? groups[i] : 0 })) : base.sortItems,
          word: typeof item.word === "string" ? item.word : "",
          maxMistakes: typeof item.maxMistakes === "number" ? item.maxMistakes : base.maxMistakes,
          clueWords: Array.isArray(item.words)
            ? (item.words as { word?: unknown; clue?: unknown }[]).map((w) => ({ word: typeof w.word === "string" ? w.word : "", clue: typeof w.clue === "string" ? w.clue : "" }))
            : base.clueWords,
          category: typeof item.category === "string" ? item.category : "",
          stations: Array.isArray(item.stations)
            ? (item.stations as { task?: unknown; answers?: unknown; hint?: unknown }[]).map((s) => ({
                task: typeof s.task === "string" ? s.task : "",
                answers: strings(s.answers, []).join("; "),
                hint: typeof s.hint === "string" ? s.hint : "",
              }))
            : base.stations,
        };
      })
    : [];
  return { type, title, questions: questions.length > 0 ? questions : [emptyQuestion(type)] };
}

/** Пустые строки в конце списка не отправляются; пустые в середине остаются, чтобы ошибку было видно. */
function trimTail<T>(items: T[], empty: (item: T) => boolean): T[] {
  let end = items.length;
  while (end > 0 && empty(items[end - 1])) end--;
  return items.slice(0, end);
}

/** Черновик → тело definition для API в формате своей игры. */
export function definitionFromDraft(draft: GameDraft) {
  return {
    questions: draft.questions.map((q) => {
      const common = { text: q.text.trim(), timeLimit: q.timeLimit, points: q.points };
      switch (draft.type) {
        case "truefalse":
          return { ...common, answer: q.answer };
        case "gaps":
        case "flashcards":
          return { ...common, answers: trimTail(q.answers.map((a) => a.trim()), (a) => a === "") };
        case "wordguess":
          return { ...common, word: q.word.trim(), maxMistakes: q.maxMistakes };
        case "quest":
          return {
            ...common,
            stations: trimTail(
              q.stations.map((s) => ({ task: s.task.trim(), answers: s.answers.split(";").map((a) => a.trim()).filter(Boolean), hint: s.hint.trim() })),
              (s) => s.task === "" && s.answers.length === 0 && s.hint === "",
            ).map(({ hint, ...s }) => (hint ? { ...s, hint } : s)),
          };
        case "crossword":
          return {
            ...common,
            words: trimTail(
              q.clueWords.map((w) => ({ word: w.word.trim(), clue: w.clue.trim() })),
              (w) => w.word === "" && w.clue === "",
            ),
          };
        case "matching":
        case "memory":
          return {
            ...common,
            pairs: trimTail(
              q.pairs.map((p) => ({ left: p.left.trim(), right: p.right.trim() })),
              (p) => p.left === "" && p.right === "",
            ),
          };
        case "sequence":
          return { ...common, items: trimTail(q.items.map((i) => i.trim()), (i) => i === "") };
        case "sorting":
          return {
            ...common,
            categories: trimTail(q.categories.map((c) => c.trim()), (c) => c === ""),
            items: trimTail(
              q.sortItems.map((i) => ({ text: i.text.trim(), category: i.category })),
              (i) => i.text === "",
            ),
          };
        default: {
          const options = trimTail(q.options.map((o) => o.trim()), (o) => o === "");
          const quiz = { ...common, options, correct: q.correct.filter((c) => c < options.length).sort((a, b) => a - b) };
          return draft.type === "jeopardy" ? { ...quiz, category: q.category.trim() } : quiz;
        }
      }
    }),
  };
}

export type DraftError =
  | "title"
  | "noQuestions"
  | "tooMany"
  | "text"
  | "options"
  | "duplicate"
  | "correct"
  | "allCorrect"
  | "blank"
  | "answers"
  | "pairs"
  | "sequenceItems"
  | "categories"
  | "sortItems"
  | "word"
  | "crosswordWords"
  | "category"
  | "stations";

const lower = (items: string[]) => items.map((i) => i.toLocaleLowerCase());
const hasDuplicates = (items: string[]) => new Set(lower(items)).size !== items.length;

/** Ошибки черновика: общие и по номеру вопроса. Пусто — можно сохранять. Окончательно проверяет сервер. */
export function validateDraft(draft: GameDraft): { form: DraftError[]; questions: Record<number, DraftError[]> } {
  const form: DraftError[] = [];
  if (draft.title.trim() === "" || draft.title.trim().length > QUIZ_LIMITS.maxTitle) form.push("title");
  if (draft.questions.length === 0) form.push("noQuestions");
  if (draft.questions.length > QUIZ_LIMITS.maxQuestions) form.push("tooMany");
  const questions: Record<number, DraftError[]> = {};
  definitionFromDraft(draft).questions.forEach((q, i) => {
    const errors: DraftError[] = [];
    if (q.text === "" || q.text.length > QUIZ_LIMITS.maxText) errors.push("text");
    if ("answers" in q) {
      if (draft.type === "gaps" && q.text !== "" && q.text.split(BLANK).length !== 2) errors.push("blank");
      if (q.answers.length === 0 || q.answers.length > 5 || q.answers.some((a) => a === "" || a.length > 100)) errors.push("answers");
      else if (hasDuplicates(q.answers.map((a) => a.replace(/ё/gi, "е")))) errors.push("duplicate");
    }
    if ("pairs" in q) {
      const lefts = q.pairs.map((p) => p.left);
      const rights = q.pairs.map((p) => p.right);
      if (q.pairs.length < 2 || q.pairs.length > (draft.type === "memory" ? 8 : 6) || [...lefts, ...rights].some((x) => x === "" || x.length > QUIZ_LIMITS.maxOption)) errors.push("pairs");
      else if (hasDuplicates(lefts) || hasDuplicates(rights)) errors.push("duplicate");
    }
    if ("items" in q && !("categories" in q)) {
      if (q.items.length < 3 || q.items.length > 8 || q.items.some((x) => x === "" || x.length > QUIZ_LIMITS.maxOption)) errors.push("sequenceItems");
      else if (hasDuplicates(q.items)) errors.push("duplicate");
    }
    if ("categories" in q) {
      if (q.categories.length < 2 || q.categories.length > 4 || q.categories.some((c) => c === "" || c.length > 100)) errors.push("categories");
      const texts = q.items.map((i) => i.text);
      if (texts.length < 2 || texts.length > 12 || texts.some((x) => x === "" || x.length > QUIZ_LIMITS.maxOption) || q.items.some((i) => i.category >= q.categories.length)) {
        errors.push("sortItems");
      } else if (hasDuplicates(texts) || hasDuplicates(q.categories)) errors.push("duplicate");
    }
    if ("word" in q && (q.word === "" || q.word.length > 30 || !/\p{L}/u.test(q.word))) errors.push("word");
    if ("words" in q) {
      const words = q.words.map((w) => w.word.toLocaleUpperCase().replace(/Ё/g, "Е"));
      if (q.words.length < 2 || q.words.length > 15 || words.some((w) => !/^\p{L}{2,15}$/u.test(w)) || q.words.some((w) => w.clue === "" || w.clue.length > 200)) {
        errors.push("crosswordWords");
      } else if (new Set(words).size !== words.length) errors.push("duplicate");
    }
    if ("stations" in q) {
      const bad = q.stations.some((s) => s.task === "" || s.task.length > QUIZ_LIMITS.maxText || ("hint" in s && s.hint.length > 200) || s.answers.length === 0 || s.answers.length > 5 || s.answers.some((a) => a.length > 100));
      if (q.stations.length < 2 || q.stations.length > 10 || bad) errors.push("stations");
      else if (q.stations.some((s) => hasDuplicates(s.answers.map((a) => a.replace(/ё/gi, "е"))))) errors.push("duplicate");
    }
    if ("category" in q && (q.category === "" || q.category.length > 50)) errors.push("category");
    if ("options" in q) {
      if (q.options.length < QUIZ_LIMITS.minOptions || q.options.length > QUIZ_LIMITS.maxOptions || q.options.some((o) => o === "" || o.length > QUIZ_LIMITS.maxOption)) {
        errors.push("options");
      } else if (hasDuplicates(q.options)) {
        errors.push("duplicate");
      }
      if (q.correct.length === 0) errors.push("correct");
      else if (q.options.length >= QUIZ_LIMITS.minOptions && q.correct.length >= q.options.length) errors.push("allCorrect");
    }
    if (errors.length > 0) questions[i] = errors;
  });
  return { form, questions };
}

export function hasErrors(result: ReturnType<typeof validateDraft>): boolean {
  return result.form.length > 0 || Object.keys(result.questions).length > 0;
}

// ---------- Комната ----------

/** Вопрос без ключа: у викторины — options/multiple, у соответствий — lefts/rights. */
export type GameQuestion = {
  text: string;
  timeLimit: number;
  points: number;
  options?: string[];
  multiple?: boolean;
  lefts?: string[];
  rights?: string[];
  items?: string[];
  categories?: string[];
  count?: number;
  mask?: string;
  maxMistakes?: number;
  width?: number;
  height?: number;
  entries?: CrosswordEntry[];
  category?: string | null;
  stationCount?: number;
};

/** Слово кроссворда для участника: где стоит, номер и подсказка — без букв. */
export type CrosswordEntry = { number: number; across: boolean; row: number; col: number; length: number; clue: string };

/** Буквы в клетках сетки по словам; клетка, где два слова требуют разных букв, — в conflicts. */
export function crosswordCells(entries: CrosswordEntry[], words: string[]) {
  const letters = new Map<string, string>();
  const conflicts = new Set<string>();
  entries.forEach((e, i) => {
    for (let k = 0; k < e.length; k++) {
      const key = e.across ? `${e.row}:${e.col + k}` : `${e.row + k}:${e.col}`;
      const letter = (words[i] ?? "")[k]?.toLocaleUpperCase() ?? "";
      const existing = letters.get(key);
      if (existing && letter && existing !== letter) conflicts.add(key);
      if (letter || !existing) letters.set(key, existing && !letter ? existing : letter);
    }
  });
  return { letters, conflicts };
}

/** Прогресс в игре из нескольких ходов: память — faces/found/open/attempts, угадай слово — mask/guessed/mistakes. */
export type GameProgress = {
  faces?: (string | null)[];
  found?: number[];
  open?: number | null;
  attempts?: number;
  mask?: string;
  guessed?: string[];
  mistakes?: number;
  maxMistakes?: number;
  words?: string[];
  results?: boolean[];
  /** Квест: пройдено станций, всего, текущее задание, подсказка (после 3 ошибок), итог последнего ответа. */
  station?: number;
  total?: number;
  task?: string;
  hint?: string;
  last?: boolean | null;
};

/** Ключ после показа решения: викторина — correct, правда/ложь — answer, пропуски — answers, соответствия — match,
 * последовательность — order (номера показанных пунктов по порядку), сортировка — groups. */
export type GameKey = {
  correct?: number[];
  answer?: boolean;
  answers?: string[];
  match?: number[];
  order?: number[];
  groups?: number[];
  cards?: string[];
  word?: string;
  words?: string[];
  stations?: { task: string; answers: string[] }[];
};
export type GameLeader = { rank: number; nickname: string; score: number };
export type GameParticipant = { id: string; nickname: string; score: number; answered: boolean; kicked: boolean; registered: boolean; team?: number | null; passed?: number | null; done?: number | null };

/** Команда (ADR-0076): номер с 0, сумма баллов участников, сколько участников. */
export type GameTeam = { index: number; score: number; members: number };

/** Команды по убыванию счёта — для таблицы на доске и у участника. */
export function teamStandings(teams: GameTeam[]): GameTeam[] {
  return [...teams].sort((a, b) => b.score - a.score || a.index - b.index);
}

export type HostState = {
  id: string;
  gameId: string;
  title: string;
  type: GameType;
  pin: string;
  state: "lobby" | "running" | "paused" | "finished";
  phase: "question" | "reveal" | "board";
  revision: number;
  serverTime: string;
  questionIndex: number;
  questionCount: number;
  guestsAllowed: boolean;
  speedBonus: boolean;
  locked: boolean;
  question: GameQuestion | null;
  key: GameKey | null;
  deadline: string | null;
  pausedRemainingMs: number | null;
  answeredCount: number;
  tally: number[] | null;
  participants: GameParticipant[];
  leaderboard: GameLeader[];
  teams: GameTeam[];
  board?: BoardCell[] | null;
  chosenId?: string | null;
  homeworkUntil?: string | null;
};

export type PlayerState = {
  sessionId: string;
  title: string;
  type: GameType;
  state: HostState["state"];
  phase: HostState["phase"];
  revision: number;
  serverTime: string;
  questionIndex: number;
  questionCount: number;
  question: GameQuestion | null;
  key: GameKey | null;
  deadline: string | null;
  pausedRemainingMs: number | null;
  myAnswer: number[] | boolean | string | object | null;
  myResult: { correct: boolean; points: number } | null;
  nickname: string;
  score: number;
  rank: number;
  participantCount: number;
  leaderboard: GameLeader[];
  progress: GameProgress | null;
  team: number | null;
  teams: GameTeam[];
  chosen?: string | null;
  myTurn?: boolean;
  homeworkUntil?: string | null;
};

/** Домашний режим (ADR-0081): колесу и своей игре нужен учитель у доски. */
export const HOMEWORK_TYPES: readonly GameType[] = GAME_TYPES.filter((type) => type !== "wheel" && type !== "jeopardy");

/** Самый поздний день срока: сервер принимает не дальше 14 суток, конец 14-го дня уже за пределом. */
export const HOMEWORK_MAX_DAYS = 13;

/** Дата для поля «date» (ГГГГ-ММ-ДД) по часам браузера. */
export function dateInputValue(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Срок домашней игры — конец выбранного дня по часам браузера; неверная дата — null. */
export function homeworkDeadline(day: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  const end = new Date(`${day}T23:59:00`);
  return Number.isNaN(end.getTime()) ? null : end.toISOString();
}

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
