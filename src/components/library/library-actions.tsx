"use client";

import { Copy, Flag, LoaderCircle, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { StatePanel } from "@/components/state-panel";
import { Button } from "@/components/ui/button";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { api } from "@/lib/api/browser";
import { fmt } from "@/lib/format";

type T = Dictionary["publicLibrary"];
type ErrorKey = keyof T["errors"];

/** Действия с материалом: скопировать себе; чужой — пожаловаться; свой — снять с публикации. Права проверяет сервер. */
export function LibraryActions({ id, title, mine, locale, t }: { id: string; title: string; mine: boolean; locale: Locale; t: T }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [copyId, setCopyId] = useState<string | null>(null);
  const [error, setError] = useState<ErrorKey | null>(null);
  const [reporting, setReporting] = useState(false);
  const [reason, setReason] = useState("");
  const [reported, setReported] = useState(false);

  async function copy() {
    setBusy(true);
    setError(null);
    const response = await api("POST", `/library/${id}/copy`, { title: fmt(t.copyTitle, { title }).slice(0, 200) });
    setBusy(false);
    if (response.ok) setCopyId(((await response.json()) as { id: string }).id);
    else setError(response.status === 404 ? "notFound" : response.status === 409 ? "limit" : "unknown");
  }

  async function report(e: FormEvent) {
    e.preventDefault();
    if (!reason.trim()) {
      setError("required");
      return;
    }

    setBusy(true);
    setError(null);
    const response = await api("POST", `/library/${id}/reports`, { reason: reason.trim().slice(0, 500) });
    setBusy(false);
    if (response.ok) {
      setReported(true);
      setReporting(false);
    } else {
      setError(response.status === 409 ? "already" : response.status === 404 ? "notFound" : "unknown");
    }
  }

  async function unpublish() {
    if (!window.confirm(t.unpublishConfirm)) return;
    setBusy(true);
    const response = await api("DELETE", `/library/${id}`);
    setBusy(false);
    if (response.ok || response.status === 404) {
      router.replace(`/${locale}/teacher/library`);
      router.refresh();
    } else {
      setError("unknown");
    }
  }

  return (
    <div className="space-y-3" data-testid="library-actions">
      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={copy} disabled={busy}>
          {busy ? <LoaderCircle aria-hidden className="animate-spin motion-reduce:animate-none" /> : <Copy aria-hidden />}
          {t.copy}
        </Button>
        {mine ? (
          <>
            <span className="text-sm text-muted-foreground">{t.mine}</span>
            <Button variant="outline" onClick={unpublish} disabled={busy}>
              <Trash2 aria-hidden />
              {t.unpublish}
            </Button>
          </>
        ) : reported ? null : (
          <Button variant="outline" onClick={() => setReporting(!reporting)} aria-expanded={reporting} disabled={busy}>
            <Flag aria-hidden />
            {t.report}
          </Button>
        )}
      </div>
      {copyId ? (
        <StatePanel variant="success" title={t.copied}>
          <Link className="text-primary underline-offset-4 hover:underline" href={`/${locale}/teacher/documents/${copyId}`}>
            {t.openCopy}
          </Link>
        </StatePanel>
      ) : null}
      {reported ? <StatePanel variant="success" title={t.reported} /> : null}
      {reporting ? (
        <form onSubmit={report} className="space-y-2 border border-border bg-card p-3" data-testid="report-form">
          <label className="grid gap-1.5 text-sm font-medium">
            {t.reportReason}
            <textarea
              name="reason"
              rows={3}
              maxLength={500}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="w-full rounded-sm border border-input bg-transparent px-2.5 py-2 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
            />
          </label>
          <p className="text-xs text-muted-foreground">{t.reportHint}</p>
          <Button type="submit" variant="destructive" disabled={busy}>
            {t.reportSend}
          </Button>
        </form>
      ) : null}
      {error ? <StatePanel variant="error" title={t.errors[error]} /> : null}
    </div>
  );
}
