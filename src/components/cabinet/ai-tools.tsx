import {
  BookOpen,
  BookOpenCheck,
  CalendarRange,
  ClipboardCheck,
  ClipboardList,
  FlaskConical,
  Lightbulb,
  ListChecks,
  NotebookPen,
  Presentation,
  Ticket,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";

type ToolKey = keyof Dictionary["shell"]["tools"];
const TOOLS: { key: ToolKey; route: string; link: keyof Dictionary["cabinet"]; Icon: LucideIcon }[] = [
  { key: "ksp", route: "ksp", link: "kspLink", Icon: ClipboardList },
  { key: "sor", route: "sor", link: "sorLink", Icon: ClipboardCheck },
  { key: "ktp", route: "ktp", link: "ktpLink", Icon: CalendarRange },
  { key: "test", route: "test", link: "testLink", Icon: ListChecks },
  { key: "worksheet", route: "worksheet", link: "worksheetLink", Icon: NotebookPen },
  { key: "homework", route: "homework", link: "homeworkLink", Icon: BookOpenCheck },
  { key: "lecture", route: "lecture", link: "lectureLink", Icon: BookOpen },
  { key: "lab", route: "lab", link: "labLink", Icon: FlaskConical },
  { key: "methodical", route: "methodical", link: "methodicalLink", Icon: Lightbulb },
  { key: "tickets", route: "tickets", link: "ticketsLink", Icon: Ticket },
  { key: "presentation", route: "presentation", link: "presentationLink", Icon: Presentation },
];

/** Быстрые AI-инструменты (ТЗ): вся карточка нажимается, а имя ссылки — только название инструмента. */
export function ToolGrid({ locale, t }: { locale: Locale; t: Dictionary }) {
  return (
    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {TOOLS.map(({ key, route, link, Icon }) => (
        <li key={key} className="group relative flex gap-3 border border-border border-t-2 border-t-primary bg-card p-4 transition-colors duration-150 focus-within:border-primary hover:border-primary">
          <span aria-hidden className="flex size-10 shrink-0 items-center justify-center bg-secondary text-primary group-hover:bg-primary group-hover:text-primary-foreground">
            <Icon className="size-5" />
          </span>
          <span className="min-w-0">
            <Link href={`/${locale}/teacher/${route}`} className="font-semibold after:absolute after:inset-0 focus-visible:outline-none">
              {t.cabinet[link]}
            </Link>
            <span className="mt-1 block text-sm text-muted-foreground">{t.shell.tools[key]}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}
