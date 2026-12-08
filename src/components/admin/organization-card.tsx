"use client";

import { Check, KeyRound, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { StatePanel } from "@/components/state-panel";
import { Button } from "@/components/ui/button";
import type { Dictionary } from "@/i18n/dictionaries";
import { api } from "@/lib/api/browser";
import { fmt } from "@/lib/format";

type T = Dictionary["admin"]["organizations"];
type Item = { id: string; name: string; bin: string; legalAddress: string; status: string; reviewNote: string | null; requesterName: string; requesterEmail: string | null };

/** Заявка учреждения: одобрить или отклонить с причиной; у действующего — ключ директора (показывается один раз). */
export function OrganizationCard({ item, t }: { item: Item; t: T }) {
  const router = useRouter();
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  async function decide(approve: boolean) {
    if (!approve && !note.trim()) {
      setMessage({ ok: false, text: t.noteRequired });
      return;
    }

    setBusy(true);
    const response = await api("POST", `/admin/organizations/${item.id}/${approve ? "approve" : "reject"}`, { note: note.trim() || null });
    setBusy(false);
    setMessage({ ok: response.ok, text: response.ok ? t.done : t.failed });
    if (response.ok) router.refresh();
  }

  async function directorKey() {
    setBusy(true);
    const response = await api("POST", `/admin/organizations/${item.id}/director-key`, {});
    setBusy(false);
    if (response.ok) {
      const { code } = (await response.json()) as { code: string };
      setMessage({ ok: true, text: fmt(t.keyCreated, { code }) });
    } else {
      setMessage({ ok: false, text: t.failed });
    }
  }

  return (
    <li className="space-y-3 border border-border bg-card p-4" data-testid="org-review-item">
      <div>
        <p className="font-medium">{item.name}</p>
        <p className="text-sm text-muted-foreground">
          {fmt(t.bin, { bin: item.bin })} · {item.legalAddress}
        </p>
        <p className="text-sm text-muted-foreground">
          {fmt(t.requester, { name: item.requesterName })}
          {item.requesterEmail ? ` · ${item.requesterEmail}` : ""}
        </p>
        {item.reviewNote ? <p className="text-sm text-destructive">{item.reviewNote}</p> : null}
      </div>
      {item.status === "pending" ? (
        <>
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
            <Button variant="destructive" onClick={() => decide(false)} disabled={busy}>
              <X aria-hidden />
              {t.reject}
            </Button>
          </div>
        </>
      ) : null}
      {item.status === "active" ? (
        <div className="space-y-1">
          <Button variant="outline" onClick={directorKey} disabled={busy}>
            <KeyRound aria-hidden />
            {t.directorKey}
          </Button>
          <p className="text-xs text-muted-foreground">{t.directorKeyHint}</p>
        </div>
      ) : null}
      {message ? <StatePanel variant={message.ok ? "success" : "error"} title={message.text} /> : null}
    </li>
  );
}
