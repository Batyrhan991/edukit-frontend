"use client";

import { CreditCard, FolderOpen, Gamepad2, LayoutDashboard, Library, MessageSquare, Presentation, School, ShieldCheck, Sparkles, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { Locale } from "@/i18n/config";
import { activeSection, cabinetHref, CABINET_SECTIONS, type CabinetSection } from "@/lib/cabinet-nav";
import { cn } from "@/lib/utils";

const ICONS: Record<CabinetSection, LucideIcon> = {
  home: LayoutDashboard,
  tools: Sparkles,
  chat: MessageSquare,
  documents: FolderOpen,
  presentations: Presentation,
  games: Gamepad2,
  library: Library,
  school: School,
  billing: CreditCard,
  admin: ShieldCheck,
};

type Props = { locale: Locale; labels: Record<CabinetSection, string>; label: string; isAdmin: boolean; billing?: boolean; chat?: boolean; games?: boolean; school?: boolean };

/** Пункты меню с подсветкой текущего раздела. «Администрирование» — только администратору, «Тариф» — при включённой оплате, «Моя школа» — при включённом модуле учреждений (права проверяет API). */
export function SidebarNav(props: Props) {
  return <SidebarLinks {...props} active={activeSection(usePathname())} />;
}

/** Те же пункты без подсветки — пока адрес страницы неизвестен (внутри Suspense). */
export function SidebarLinks({ locale, labels, label, isAdmin, billing = false, chat = false, games = false, school = false, active = null }: Props & { active?: CabinetSection | null }) {
  return (
    <nav aria-label={label}>
      <ul className="space-y-0.5">
        {CABINET_SECTIONS.filter((s) => (s !== "admin" || isAdmin) && (s !== "billing" || billing) && (s !== "chat" || chat) && (s !== "games" || games) && (s !== "school" || school)).map((section) => {
          const Icon = ICONS[section];
          const current = active === section;
          return (
            <li key={section}>
              <Link
                href={`/${locale}${cabinetHref(section)}`}
                aria-current={current ? "page" : undefined}
                className={cn(
                  "flex min-h-11 items-center gap-3 px-3 text-sm transition-colors duration-150",
                  current ? "bg-navy-active font-semibold text-navy-foreground" : "font-medium text-navy-muted hover:bg-navy-active/60 hover:text-navy-foreground",
                )}
              >
                <Icon aria-hidden className="size-4 shrink-0" />
                {labels[section]}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
