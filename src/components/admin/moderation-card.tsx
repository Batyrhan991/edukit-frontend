"use client";

import { Check, Eye, EyeOff, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { LibraryContent } from "@/components/library/library-content";
import { StatePanel } from "@/components/state-panel";
import { Button } from "@/components/ui/button";
import type { Dictionary } from "@/i18n/dictionaries";
import { api } from "@/lib/api/browser";
import { fmt } from "@/lib/format";

type T = Dictionary["admin"]["library"];
type Item = { id: string; title: string; kind: string; authorName: string; status: string; reviewReason?: string | null; reportCount: number | string; reports: string[]; stopWords: string[] };
type Loaded = { contentSchema: string; content: unknown };

/** Материал в очереди модерации: жалобы, найденные слова, просмотр содержимого, «оставить» или «снять» с причиной. */
export function ModerationCard({ item, kindLabel, reasonLabel, t, tp }: { item: Item; kindLabel: string; reasonLabel: string; t: T; tp: Dictionary["presentation"] }) {
  const router = useRouter();
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [shown, setShown] = useState(false);

  async function toggle() {
    if (!shown && !loaded) {
      const response = await api("GET", `/admin/library/${item.id}`);
      if (response.ok) setLoaded((await response.json()) as Loaded);
    }

    setShown(!shown);
  }

  async function decide(approve: boolean) {
    if (!approve && !note.trim()) {
      setMessage({ ok: false, text: t.noteRequired });
      return;
    }

    setBusy(true);
    const response = await api("POST", `/admin/library/${item.id}/${approve ? "approve" : "remove"}`, { note: note.trim() || null });
    setBusy(false);
    if (response.ok) {
      setMessage({ ok: true, text: t.done });
      router.refresh();
    } else {
      setMessage({ ok: false, text: t.failed });
    }
  }

  return (
    <li className="space-y-3 border border-border bg-card p-4" data-testid="moderation-item">
      <div>
        <p className="font-medium">{item.title}</p>
        <p className="text-sm text-muted-foreground">
          {kindLabel} · {fmt(t.by, { name: item.authorName })} · {reasonLabel}
        </p>
      </div>
      {item.reports.length > 0 ? (
        <div className="text-sm">
          <p className="font-medium">{fmt(t.reports, { count: String(item.reportCount) })}</p>
          <ul className="list-disc pl-5">
            {item.reports.map((r, i) => (
              <li key={i}>{r}</li>
            ))}
          </ul>
        </div>
      ) : null}
      {item.stopWords.length > 0 ? <p className="text-sm text-destructive">{fmt(t.stopWords, { words: item.stopWords.join(", ") })}</p> : null}
      <Button variant="ghost" size="sm" onClick={toggle} aria-expanded={shown}>
        {shown ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
        {shown ? t.hide : t.show}
      </Button>
      {shown && loaded ? <LibraryContent itemId={item.id} schema={loaded.contentSchema} content={loaded.content} title={item.title} tp={tp} /> : null}
      <label className="grid gap-1.5 text-sm font-medium">
        {t.note}
        <input
          value={note}
          maxLength={500}
          onChange={(e) => setNote(e.target.value)}
          className="h-10 rounded-sm border border-input bg-transparent px-2.5 outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
        />
      </label>
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => decide(true)} disabled={busy}>
          <Check aria-hidden />
          {t.approve}
        </Button>
        {item.status !== "removed" ? (
          <Button variant="destructive" onClick={() => decide(false)} disabled={busy}>
            <Trash2 aria-hidden />
            {t.remove}
          </Button>
        ) : null}
      </div>
      {message ? <StatePanel variant={message.ok ? "success" : "error"} title={message.text} /> : null}
    </li>
  );
}
