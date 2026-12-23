"use client";

import { Check, Copy } from "lucide-react";
import { useEffect, useState } from "react";
import { QrCode } from "@/components/auth/qr-code";
import { Button } from "@/components/ui/button";
import type { Dictionary } from "@/i18n/dictionaries";
import { displayCode } from "@/lib/assignments";

/** Выдача задания (ADR-0095): код, ссылка и QR. Кто откроет — появится в таблице ниже. */
export function AssignmentShare({ t, locale, code }: { t: Dictionary["assignments"]["share"]; locale: string; code: string }) {
  // Адрес сайта известен только в браузере: ссылка и QR появляются после монтирования.
  const [origin, setOrigin] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setOrigin(window.location.origin);
  }, []);
  const link = origin ? `${origin}/${locale}/join?code=${code}` : null;

  return (
    <section className="flex flex-wrap items-start justify-between gap-6 border border-border bg-card p-5" aria-labelledby="share-title" data-testid="assignment-share">
      <div className="min-w-0 max-w-prose flex-1 basis-72 space-y-3">
        <h2 id="share-title" className="text-xl font-semibold">
          {t.title}
        </h2>
        <p className="text-sm text-muted-foreground">{t.hint}</p>
        <p>
          <span className="block text-sm text-muted-foreground">{t.code}</span>
          <span className="font-mono text-2xl font-bold tracking-widest" data-testid="assignment-code">
            {displayCode(code)}
          </span>
        </p>
        {link ? (
          <div className="flex flex-wrap items-center gap-2">
            <code className="break-all text-xs">{link}</code>
            <Button
              type="button"
              variant="outline"
              onClick={async () => {
                await navigator.clipboard?.writeText(link);
                setCopied(true);
              }}
            >
              {copied ? <Check className="size-4" aria-hidden /> : <Copy className="size-4" aria-hidden />}
              <span aria-live="polite">{copied ? t.copied : t.copy}</span>
            </Button>
          </div>
        ) : null}
      </div>
      {link ? <QrCode value={link} label={t.qr} size={180} /> : <span className="size-[180px]" aria-hidden />}
    </section>
  );
}
