import type { KspDocument } from "@/lib/api/browser";
import { KMZH_COLUMNS, kmzhRows, type KmzhLabels } from "@/lib/ksp-doc";
import { cn } from "@/lib/utils";

const KMZH_TOTAL = KMZH_COLUMNS.reduce((a, b) => a + b, 0);

/**
 * КСП как бланк ҚМЖ (ADR-0067): та же таблица, что уйдёт в редактор и в Word. Подписи — на языке плана.
 * Текст AI выводится только как текст (React экранирует его) — разметка и скрипты из ответа не исполняются.
 */
export function KspView({ labels, ksp }: { labels: KmzhLabels; ksp: KspDocument }) {
  const number = ksp.header?.lessonNumber;
  return (
    <article className="space-y-4" data-testid="ksp-document">
      <header className="space-y-1 text-center">
        <p className="text-sm font-semibold">{labels.ministry}</p>
        <h2 className="text-xl font-bold tracking-tight">
          {labels.title}
          {number ? ` ${labels.number.replace("{n}", String(number))}` : null}
        </h2>
      </header>
      <div className="overflow-x-auto border border-border bg-card">
        <table className="w-full min-w-[760px] table-fixed border-collapse text-left text-sm">
          <colgroup>
            {KMZH_COLUMNS.map((px, i) => (
              <col key={i} style={{ width: `${(px / KMZH_TOTAL) * 100}%` }} />
            ))}
          </colgroup>
          <tbody className="align-top">
            {kmzhRows(ksp, labels).map((row, i) => (
              <tr key={i}>
                {row.map((cell, j) => {
                  const Tag = cell.header ? "th" : "td";
                  return (
                    <Tag
                      key={j}
                      colSpan={cell.span}
                      scope={cell.header ? "col" : undefined}
                      className={cn("border border-border px-2.5 py-2", cell.header && "bg-muted text-center font-semibold")}
                    >
                      {cell.lines.map((line, k) => (
                        <p key={k} className={k > 0 ? "mt-1" : undefined}>
                          {line.map((part, m) => (part.bold ? <strong key={m}>{part.text}</strong> : <span key={m}>{part.text}</span>))}
                        </p>
                      ))}
                    </Tag>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {ksp.homework ? (
        <p>
          <strong>{labels.homework}</strong> {ksp.homework}
        </p>
      ) : null}
      <p className="font-semibold">{labels.total.replace("{n}", String(ksp.totalPoints))}</p>
      {ksp.sources.length > 0 ? (
        <section className="space-y-1">
          <h3 className="font-semibold">{labels.sources}</h3>
          <ul className="list-disc pl-5">
            {ksp.sources.map((s) => (
              <li key={s.id}>{s.title}</li>
            ))}
          </ul>
        </section>
      ) : null}
      <p className="font-semibold">{labels.checked}</p>
    </article>
  );
}
