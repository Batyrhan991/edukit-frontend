"use client";

import { Menu, X } from "lucide-react";
import { usePathname } from "next/navigation";
import { useEffect, useRef, type ReactNode } from "react";

/**
 * Меню кабинета на узком экране: кнопка открывает боковую панель в модальном окне (<dialog>):
 * фокус внутри, Esc закрывает, после перехода по ссылке окно закрывается само.
 */
export function MobileMenu({ openLabel, closeLabel, children }: { openLabel: string; closeLabel: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const pathname = usePathname();

  useEffect(() => {
    ref.current?.close();
  }, [pathname]);

  return (
    <>
      <button
        type="button"
        onClick={() => ref.current?.showModal()}
        className="flex size-11 items-center justify-center border border-border text-foreground hover:bg-muted lg:hidden"
        aria-haspopup="dialog"
      >
        <Menu aria-hidden className="size-5" />
        <span className="sr-only">{openLabel}</span>
      </button>
      <dialog
        ref={ref}
        aria-label={openLabel}
        className="fixed inset-y-0 left-0 m-0 h-dvh max-h-none w-[min(20rem,85vw)] max-w-none overflow-hidden border-r border-navy-border bg-navy p-0 text-navy-foreground backdrop:bg-black/50"
        onClick={(e) => {
          if (e.target === e.currentTarget) e.currentTarget.close(); // нажатие по затемнению
          else if ((e.target as HTMLElement).closest("a")) e.currentTarget.close();
        }}
      >
        <div className="flex h-full flex-col">
          <div className="flex justify-end p-2">
            <button
              type="button"
              onClick={() => ref.current?.close()}
              className="flex size-11 items-center justify-center text-navy-muted hover:bg-navy-active hover:text-navy-foreground"
            >
              <X aria-hidden className="size-5" />
              <span className="sr-only">{closeLabel}</span>
            </button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
        </div>
      </dialog>
    </>
  );
}
