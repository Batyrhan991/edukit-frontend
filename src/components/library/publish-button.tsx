"use client";

import { LoaderCircle, Share2 } from "lucide-react";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { StatePanel } from "@/components/state-panel";
import { Button } from "@/components/ui/button";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { api } from "@/lib/api/browser";

type T = Dictionary["publish"];
type Outcome = { kind: "published" | "review" | "republished"; id: string } | { kind: "personalData" | "failed" };

/**
 * Публикация сохранённой версии документа в общей библиотеке (ADR-0060): описание, затем ответ сервера — опубликовано,
 * на проверке или отказ из-за личных данных. С несохранёнными правками кнопка недоступна.
 */
export function PublishButton({ documentId, saved, locale, t }: { documentId: string; saved: boolean; locale: Locale; t: T }) {
  const [open, setOpen] = useState(false);
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<Outcome | null>(null);

  async function publish(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setOutcome(null);
    const response = await api("POST", "/library", { documentId, description: description.trim() || null });
    setBusy(false);
    if (response.ok) {
      const data = (await response.json()) as { id: string; status: string; reviewReason?: string | null };
      setOutcome({ kind: data.status === "published" ? "published" : data.reviewReason === "republished" ? "republished" : "review", id: data.id });
      setOpen(false);
    } else {
      setOutcome({ kind: response.status === 422 ? "personalData" : "failed" });
    }
  }

  return (
    <div className="space-y-2" data-testid="publish">
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="secondary" onClick={() => setOpen(!open)} aria-expanded={open} disabled={!saved || busy} aria-describedby={saved ? undefined : "publish-hint"}>
          <Share2 aria-hidden />
          {t.button}
        </Button>
        {!saved ? (
          <p id="publish-hint" className="text-sm text-muted-foreground">
            {t.saveFirst}
          </p>
        ) : null}
      </div>
      {open && saved ? (
        <form onSubmit={publish} className="space-y-2 border border-border bg-card p-3" aria-label={t.title}>
          <label className="grid gap-1.5 text-sm font-medium">
            {t.description}
            <textarea
              name="description"
              rows={2}
              maxLength={500}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-sm border border-input bg-transparent px-2.5 py-2 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
            />
          </label>
          <p className="text-xs text-muted-foreground">{t.descriptionHint}</p>
          <p className="text-xs text-muted-foreground">{t.note}</p>
          <div className="flex gap-2">
            <Button type="submit" disabled={busy}>
              {busy ? <LoaderCircle aria-hidden className="animate-spin motion-reduce:animate-none" /> : <Share2 aria-hidden />}
              {t.submit}
            </Button>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              {t.cancel}
            </Button>
          </div>
        </form>
      ) : null}
      {outcome && "id" in outcome ? (
        <StatePanel variant={outcome.kind === "published" ? "success" : "offline"} title={t[outcome.kind]}>
          <Link className="text-primary underline-offset-4 hover:underline" href={`/${locale}/teacher/library/${outcome.id}`}>
            {t.view}
          </Link>
        </StatePanel>
      ) : outcome ? (
        <StatePanel variant="error" title={t[outcome.kind]} />
      ) : null}
    </div>
  );
}
