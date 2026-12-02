import { describe, expect, it } from "vitest";
import type { KspDocument } from "@/lib/api/browser";
import { kmzhDate, kmzhRows, kspToDoc, splitNumbered, type DocNode } from "@/lib/ksp-doc";
import en from "../../messages/en.json";
import kk from "../../messages/kk.json";
import ru from "../../messages/ru.json";

// Узлы и метки, которые принимает сервер (ADR-0039, TiptapContentValidator).
const allowedNodes = new Set(["doc", "paragraph", "text", "heading", "bulletList", "orderedList", "listItem", "blockquote", "hardBreak", "horizontalRule", "table", "tableRow", "tableHeader", "tableCell"]);
const allowedMarks = new Set(["bold", "italic", "underline", "strike"]);

const step = (title: string, minutes: number, points: number, aiElement = false) => ({
  title,
  minutes,
  teacherActivity: "1. Амандасу.\n2. Тапсырма беру.",
  studentActivity: "Тапсырманы орындайды.",
  assessment: "- анықтамасын біледі;\n- графикті салады.",
  points,
  resources: "Оқулық, слайд",
  aiElement,
});

const ksp: KspDocument = {
  topic: "Дәрежелік функция, оның қасиеттері мен графигі",
  subject: "Алгебра және анализ бастамалары",
  grade: "11",
  section: "Дәрежелер мен түбірлер",
  learningObjectives: [{ code: "11.4.1.6", text: "дәрежелік функцияның қасиеттерін анықтау" }],
  goals: { all: "анықтамасын біледі", most: "қасиеттерін сипаттайды", some: "теңдеулерді шешеді" },
  values: "Аналитикалық ойлау, дәлдік",
  phases: [
    { kind: "start", minutes: 5, steps: [step("Ұйымдастыру", 5, 1)] },
    { kind: "middle", minutes: 30, steps: [step("Жаңа білім", 10, 3), step("Жеке жұмыс", 10, 3), step("ЖИ элементі", 10, 3, true)] },
    { kind: "end", minutes: 5, steps: [step("Рефлексия", 5, 0)] },
  ],
  homework: "№ 4.15",
  totalPoints: 10,
  sources: [],
  warnings: ["Тексеріңіз"],
  header: { teacherName: "Айгерим Серикова", date: "2026-11-18", lessonNumber: 10 },
};

function walk(node: DocNode, visit: (n: DocNode) => void) {
  visit(node);
  node.content?.forEach((c) => walk(c, visit));
}

describe("KMZh (ҚМЖ) template", () => {
  it("uses only nodes and marks the server accepts, never empty text", () => {
    const doc = kspToDoc(ksp, kk.ksp.kmzh);
    expect(doc.type).toBe("doc");
    walk(doc, (n) => {
      expect(allowedNodes.has(n.type)).toBe(true);
      if (n.type === "text") expect(n.text?.trim().length).toBeGreaterThan(0);
      n.marks?.forEach((m) => expect(allowedMarks.has(m.type)).toBe(true));
    });
  });

  it("follows the ministry form: 6 columns in every row, header fields, flow by phases", () => {
    const rows = kmzhRows(ksp, kk.ksp.kmzh);
    for (const row of rows) expect(row.reduce((sum, c) => sum + c.span, 0)).toBe(6);
    const json = JSON.stringify(kspToDoc(ksp, kk.ksp.kmzh));
    for (const label of ["Қазақстан Республикасы оқу-ағарту министрлігі", "Қысқа мерзімді сабақ жоспары №10", "Педагогтің аты-жөні:", "Айгерим Серикова", "18.11.2026", "Сабақтың барысы", "Сабақтың ортасы", "ЖИ элементі", "Барлық оқушылар:", "Тексерілді"]) {
      expect(json).toContain(label);
    }
    // Начало, три подэтапа середины, конец + 11 строк шапки и заголовков.
    expect(rows).toHaveLength(11 + 5);
    expect(json).not.toContain("Тексеріңіз"); // предупреждения — не часть документа
    // Ширины колонок из образца: у каждой ячейки — ширины колонок, которые она занимает.
    const table = kspToDoc(ksp, kk.ksp.kmzh).content!.find((n) => n.type === "table")!;
    const flowRow = table.content![table.content!.length - 1];
    expect(flowRow.content!.map((c) => c.attrs!.colwidth)).toEqual([[93], [153, 225], [210], [208], [104]]);
  });

  it("labels the form in the plan's language and leaves empty header fields blank", () => {
    const plain = { ...ksp, section: null, header: { teacherName: null, date: null, lessonNumber: null } };
    const doc = kspToDoc(plain, ru.ksp.kmzh);
    expect(doc.content![1].content![0].text).toBe("Краткосрочный план урока"); // без номера урока
    expect(JSON.stringify(kspToDoc(ksp, en.ksp.kmzh))).toContain("Short-term lesson plan No. 10");
    expect(kmzhDate("2026-11-18")).toBe("18.11.2026");
    expect(kmzhDate("bad")).toBe("bad");
  });

  it("puts numbered actions written in one line on separate lines", () => {
    expect(splitNumbered("1. Сәлемдесу. 2. «Жылы лебіз» әдісі. 3. Үй тапсырмасы.")).toBe("1. Сәлемдесу.\n2. «Жылы лебіз» әдісі.\n3. Үй тапсырмасы.");
    expect(splitNumbered("Мәні 2.5 тең. y = x^2 болады.")).toBe("Мәні 2.5 тең. y = x^2 болады.");
  });

  it("has the same template keys in every language", () => {
    expect(Object.keys(kk.ksp.kmzh).sort()).toEqual(Object.keys(ru.ksp.kmzh).sort());
    expect(Object.keys(en.ksp.kmzh).sort()).toEqual(Object.keys(ru.ksp.kmzh).sort());
  });
});
