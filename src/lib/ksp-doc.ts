import type { KspDocument } from "@/lib/api/browser";

/** Узел документа Tiptap (JSON). Сервер принимает только узлы и метки из ADR-0039. */
export type DocNode = {
  type: string;
  attrs?: Record<string, unknown>;
  content?: DocNode[];
  text?: string;
  marks?: { type: string }[];
};

/** Подписи бланка ҚМЖ на языке плана (messages: ksp.kmzh). */
export type KmzhLabels = {
  ministry: string;
  title: string;
  number: string;
  subject: string;
  section: string;
  teacher: string;
  date: string;
  grade: string;
  attendance: string;
  absent: string;
  topic: string;
  objectives: string;
  goals: string;
  all: string;
  most: string;
  some: string;
  values: string;
  flow: string;
  colStage: string;
  colTeacher: string;
  colStudents: string;
  colAssessment: string;
  colResources: string;
  start: string;
  middle: string;
  end: string;
  minutes: string;
  points: string;
  homework: string;
  total: string;
  checked: string;
  sources: string;
  aiBadge: string;
};

/** Строка ячейки бланка: части текста, жирные — подписи. */
export type KmzhLine = { text: string; bold?: boolean }[];
export type KmzhCell = { span: number; header?: boolean; lines: KmzhLine[] };
export type KmzhRow = KmzhCell[];

const fill = (template: string, values: Record<string, string | number>) => template.replace(/\{(\w+)\}/g, (m, k: string) => (k in values ? String(values[k]) : m));

/** «2026-11-18» → «18.11.2026» (так в бланке); другое значение — как есть. */
export function kmzhDate(value: string | null | undefined): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value ?? "");
  return m ? `${m[3]}.${m[2]}.${m[1]}` : (value ?? "");
}

/**
 * AI иногда пишет нумерованные действия в одну строку («1. … 2. …»): такой пункт переносится на новую строку, как в
 * бланке. Десятичные числа («2.5») не трогаются — нужен пробел после точки и знак конца фразы перед номером.
 */
export const splitNumbered = (value: string): string => value.replace(/([.!?;:»"')])\s+(?=\d{1,2}\.\s)/g, "$1\n");

const lines = (value: string | null | undefined): KmzhLine[] =>
  splitNumbered(value ?? "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => [{ text: l }]);

/**
 * Таблица бланка ҚМЖ по образцу Министерства просвещения (ADR-0067): 6 колонок; строки шапки «подпись (2) | значение (4)»,
 * затем «Сабақтың барысы» и ход урока «этап | педагог (2) | учащиеся | оценивание | ресурсы». Одна модель — и для страницы,
 * и для документа редактора (а через него — Word и PDF).
 */
export function kmzhRows(ksp: KspDocument, l: KmzhLabels): KmzhRow[] {
  const pair = (label: string, value: KmzhLine[]): KmzhRow => [
    { span: 2, lines: [[{ text: label, bold: true }]] },
    { span: 4, lines: value },
  ];
  const header = ksp.header ?? null;
  const rows: KmzhRow[] = [
    pair(l.subject, [[{ text: ksp.subject }]]),
    pair(l.section, ksp.section ? [[{ text: ksp.section }]] : []),
    pair(l.teacher, header?.teacherName ? [[{ text: header.teacherName }]] : []),
    pair(l.date, header?.date ? [[{ text: kmzhDate(header.date) }]] : []),
    [
      { span: 2, lines: [[{ text: fill(l.grade, { g: ksp.grade }), bold: true }]] },
      { span: 4, lines: [[{ text: `${l.attendance}        ${l.absent}` }]] },
    ],
    pair(l.topic, [[{ text: ksp.topic }]]),
    pair(
      l.objectives,
      ksp.learningObjectives.map((o) => [{ text: `${o.code} ${o.text}` }]),
    ),
    pair(l.goals, [
      [{ text: `${l.all} `, bold: true }, { text: ksp.goals.all }],
      [{ text: `${l.most} `, bold: true }, { text: ksp.goals.most }],
      [{ text: `${l.some} `, bold: true }, { text: ksp.goals.some }],
    ]),
    pair(l.values, [[{ text: ksp.values }]]),
    [{ span: 6, header: true, lines: [[{ text: l.flow, bold: true }]] }],
    [
      { span: 1, header: true, lines: [[{ text: l.colStage, bold: true }]] },
      { span: 2, header: true, lines: [[{ text: l.colTeacher, bold: true }]] },
      { span: 1, header: true, lines: [[{ text: l.colStudents, bold: true }]] },
      { span: 1, header: true, lines: [[{ text: l.colAssessment, bold: true }]] },
      { span: 1, header: true, lines: [[{ text: l.colResources, bold: true }]] },
    ],
  ];

  const phaseName: Record<string, string> = { start: l.start, middle: l.middle, end: l.end };
  for (const phase of ksp.phases) {
    const single = phase.steps.length === 1;
    phase.steps.forEach((step, i) => {
      const stage: KmzhLine[] = [];
      if (i === 0) {
        stage.push([{ text: phaseName[phase.kind] ?? phase.kind, bold: true }]);
        stage.push([{ text: fill(l.minutes, { n: Number(phase.minutes) }) }]);
      }
      if (!single) {
        const title = step.aiElement && !step.title.includes(l.aiBadge) ? `${step.title} (${l.aiBadge})` : step.title;
        stage.push([{ text: `${title} (${fill(l.minutes, { n: Number(step.minutes) })})`, bold: i > 0 }]);
      }
      const assessment = lines(step.assessment);
      if (Number(step.points) > 0) assessment.push([{ text: fill(l.points, { n: Number(step.points) }), bold: true }]);
      rows.push([
        { span: 1, lines: stage },
        { span: 2, lines: lines(step.teacherActivity) },
        { span: 1, lines: lines(step.studentActivity) },
        { span: 1, lines: assessment },
        { span: 1, lines: lines(step.resources) },
      ]);
    });
  }

  return rows;
}

/** Текстовый узел: пустой текст редактор не допускает — возвращаем пустой список. Пробелы внутри сохраняются. */
export function text(value: string | null | undefined, bold = false): DocNode[] {
  const raw = value ?? "";
  if (!raw.trim()) return [];
  return [bold ? { type: "text", text: raw, marks: [{ type: "bold" }] } : { type: "text", text: raw }];
}

export const paragraph = (...parts: DocNode[][]): DocNode => {
  const content = parts.flat();
  return content.length > 0 ? { type: "paragraph", content } : { type: "paragraph" };
};

export const heading = (level: number, value: string): DocNode => ({ type: "heading", attrs: { level }, content: text(value) });

export const bullets = (items: readonly string[]): DocNode => ({
  type: "bulletList",
  content: items.filter((i) => i.trim()).map((i) => ({ type: "listItem", content: [paragraph(text(i))] })),
});

export const cell = (type: "tableCell" | "tableHeader", value: string): DocNode => ({
  type,
  attrs: { colspan: 1, rowspan: 1, colwidth: null },
  content: [paragraph(text(value, type === "tableHeader"))],
});

/** Ширины 6 колонок бланка в px — пропорции сетки образца ҚМЖ (Word: 1389, 2296, 3374, 3147, 3118, 1560). */
export const KMZH_COLUMNS = [93, 153, 225, 210, 208, 104] as const;

const cellNode = (c: KmzhCell, start: number): DocNode => ({
  type: c.header ? "tableHeader" : "tableCell",
  attrs: { colspan: c.span, rowspan: 1, colwidth: KMZH_COLUMNS.slice(start, start + c.span) },
  content: c.lines.length > 0 ? c.lines.map((line) => paragraph(...line.map((part) => text(part.text, !!part.bold)))) : [paragraph()],
});

/**
 * КСП → документ редактора в виде бланка ҚМЖ (ADR-0067): строка министерства, заголовок с номером, одна таблица бланка,
 * домашнее задание, лист оценивания, источники и «Тексерілді». Подписи — на языке плана.
 */
export function kspToDoc(ksp: KspDocument, l: KmzhLabels): DocNode {
  const number = ksp.header?.lessonNumber;
  const content: DocNode[] = [
    paragraph(text(l.ministry, true)),
    heading(1, number ? `${l.title} ${fill(l.number, { n: Number(number) })}` : l.title),
    {
      type: "table",
      content: kmzhRows(ksp, l).map((row) => {
        let start = 0;
        return {
          type: "tableRow",
          content: row.map((cell) => {
            const node = cellNode(cell, start);
            start += cell.span;
            return node;
          }),
        };
      }),
    },
  ];
  if (ksp.homework?.trim()) content.push(paragraph(text(`${l.homework} `, true), text(ksp.homework)));
  content.push(paragraph(text(fill(l.total, { n: Number(ksp.totalPoints) }), true)));
  if (ksp.sources.length > 0) content.push(heading(2, l.sources), bullets(ksp.sources.map((s) => s.title)));
  content.push(paragraph(text(l.checked, true)));
  return { type: "doc", content: content.filter((n) => n.type !== "bulletList" || (n.content?.length ?? 0) > 0) };
}
