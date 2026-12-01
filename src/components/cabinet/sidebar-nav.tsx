"use client";

import { CreditCard, FolderOpen, LayoutDashboard, Library, Presentation, ShieldCheck, Sparkles, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { Locale } from "@/i18n/config";
import { activeSection, cabinetHref, CABINET_SECTIONS, type CabinetSection } from "@/lib/cabinet-nav";
import { cn } from "@/lib/utils";

const ICONS: Record<CabinetSection, LucideIcon> = {
  home: LayoutDashboard,
  tools: Sparkles,
  documents: FolderOpen,
  presentations: Presentation,
  library: Library,
  billing: CreditCard,
  admin: ShieldCheck,
};

type Props = { locale: Locale; labels: Record<CabinetSection, string>; label: string; isAdmin: boolean; billing?: boolean };

/** Пункты меню с подсветкой текущего раздела. «Администрирование» — только администратору, «Тариф» — при включённой оплате (права проверяет API). */
export function SidebarNav(props: Props) {
  return <SidebarLinks {...props} active={activeSection(usePathname())} />;
}

/** Те же пункты без подсветки — пока адрес страницы неизвестен (внутри Suspense). */
export function SidebarLinks({ locale, labels, label, isAdmin, billing = false, active = null }: Props & { active?: CabinetSection | null }) {
  return (
    <nav aria-label={label}>
      <ul className="space-y-1">
        {CABINET_SECTIONS.filter((s) => (s !== "admin" || isAdmin) && (s !== "billing" || billing)).map((section) => {
          const Icon = ICONS[section];
          const current = active === section;
          return (
            <li key={section}>
              <Link
                href={`/${locale}${cabinetHref(section)}`}
                aria-current={current ? "page" : undefined}
                className={cn(
                  "flex min-h-11 items-center gap-3 border-l-2 px-3 text-sm font-medium transition-colors duration-150",
                  current
                    ? "border-primary bg-secondary text-secondary-foreground"
                    : "border-transparent text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
              >
                <Icon aria-hidden className={cn("size-5 shrink-0", current && "text-primary")} />
                {labels[section]}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
