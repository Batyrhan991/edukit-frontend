import { Check, Square } from "lucide-react";
import type { CSSProperties } from "react";

type Art = { plan: string; planRows: string[]; quiz: string; quizQuestion: string; quizRight: string; quizWrong: string; label: string };

/**
 * Иллюстрация первого экрана по макету: план урока и квиз над низкополигональной открытой книгой на фоне линий
 * тетради. Рисунок декоративный, его смысл — в подписи для экранного диктора.
 */
export function HeroArt({ t }: { t: Art }) {
  return (
    <figure role="img" aria-label={t.label} className="relative mx-auto aspect-[5/4] w-full max-w-[560px] select-none">
      {/* Линии тетради и метки углов */}
      <svg aria-hidden viewBox="0 0 560 448" className="absolute inset-0 h-full w-full text-grid" fill="none">
        {[64, 112, 160, 208, 256, 304, 352].map((y) => (
          <line key={y} x1="0" x2="560" y1={y} y2={y} stroke="currentColor" strokeWidth="1.5" />
        ))}
        <rect x="372" y="40" width="160" height="40" stroke="currentColor" strokeWidth="1.5" />
        <circle cx="300" cy="250" r="150" stroke="currentColor" strokeWidth="1" />
      </svg>

      <Card className="left-[8%] top-[6%] w-[52%]" rotate={-7} delay={250}>
        <p className="text-sm font-semibold sm:text-lg">{t.plan}</p>
        <ul className="mt-2 divide-y divide-white/15 text-xs text-white/80">
          {t.planRows.map((row) => (
            <li key={row} className="py-1.5">
              {row}
            </li>
          ))}
        </ul>
      </Card>

      <Card className="right-[2%] top-[22%] w-[50%]" rotate={5} delay={450}>
        <p className="text-sm font-semibold leading-tight sm:text-lg">{t.quiz}</p>
        <p className="mt-1 text-xs text-white/80">{t.quizQuestion}</p>
        <p className="mt-2 flex items-center gap-1.5 bg-white/15 px-2 py-1 text-xs">
          <Check aria-hidden className="size-3.5" />
          {t.quizRight}
        </p>
        <p className="mt-1 hidden items-center gap-1.5 px-2 py-1 text-xs text-white/75 sm:flex">
          <Square aria-hidden className="size-3" />
          {t.quizWrong}
        </p>
      </Card>

      {/* Открытая книга из граней */}
      <svg aria-hidden viewBox="0 0 560 448" className="hero-rise absolute inset-0 h-full w-full" style={{ "--hero-delay": "100ms" } as CSSProperties}>
        {/* Обложка */}
        <polygon points="70,392 280,436 490,392 470,378 280,418 90,378" fill="#0b213e" />
        {/* Левая страница: грани от внешнего края к корешку */}
        <polygon points="90,378 175,318 205,372" fill="#5b8de6" />
        <polygon points="90,378 205,372 280,418" fill="#2159d0" />
        <polygon points="175,318 262,292 205,372" fill="#a9c6f5" />
        <polygon points="205,372 262,292 280,418" fill="#7fa8ee" />
        {/* Правая страница */}
        <polygon points="470,378 385,318 355,372" fill="#5b8de6" />
        <polygon points="470,378 355,372 280,418" fill="#2159d0" />
        <polygon points="385,318 298,292 355,372" fill="#cfe0fb" />
        <polygon points="355,372 298,292 280,418" fill="#a9c6f5" />
        <polyline points="90,378 280,418 470,378" fill="none" stroke="#0b213e" strokeWidth="3" strokeLinejoin="round" />
      </svg>
    </figure>
  );
}

function Card({ className, rotate, delay, children }: { className: string; rotate: number; delay: number; children: React.ReactNode }) {
  return (
    <div
      className={`hero-card absolute border border-white/10 bg-navy-surface p-3 text-white sm:p-4 shadow-[0_18px_40px_-18px_rgba(11,33,62,0.55)] ${className}`}
      style={{ "--card-rotate": `${rotate}deg`, "--hero-delay": `${delay}ms` } as CSSProperties}
    >
      {children}
    </div>
  );
}
