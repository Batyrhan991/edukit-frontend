import { crosswordCells, type CrosswordEntry } from "@/lib/games";
import { cn } from "@/lib/utils";

/**
 * Сетка кроссворда: клетки слов, номера в клетках начала, буквы из words (по порядку слов). Конфликт букв на пересечении —
 * красная рамка. Только показ: ввод — полями по подсказкам (удобнее на телефоне и с клавиатуры).
 */
export function CrosswordGrid({ width, height, entries, words, label }: { width: number; height: number; entries: CrosswordEntry[]; words: string[]; label: string }) {
  const { letters, conflicts } = crosswordCells(entries, words);
  const numbers = new Map(entries.map((e) => [`${e.row}:${e.col}`, e.number]));
  return (
    <div role="img" aria-label={label} className="overflow-x-auto">
      <div className="grid w-max gap-px" style={{ gridTemplateColumns: `repeat(${width}, 2rem)` }}>
        {Array.from({ length: width * height }, (_, i) => {
          const key = `${Math.floor(i / width)}:${i % width}`;
          if (!letters.has(key)) return <div key={key} className="size-8" />;
          return (
            <div key={key} className={cn("relative flex size-8 items-center justify-center border bg-card text-base font-semibold uppercase", conflicts.has(key) ? "border-destructive text-destructive" : "border-foreground/40")}>
              {numbers.has(key) ? <span className="absolute top-0 left-0.5 text-[0.55rem] leading-none font-normal text-muted-foreground">{numbers.get(key)}</span> : null}
              {letters.get(key)}
            </div>
          );
        })}
      </div>
    </div>
  );
}
