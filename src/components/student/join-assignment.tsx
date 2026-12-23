"use client";

import { useRouter } from "next/navigation";
import { useId, useState, type FormEvent } from "react";
import { assignmentError } from "@/components/assignments/assignment-forms";
import { StatePanel } from "@/components/state-panel";
import { Button } from "@/components/ui/button";
import type { Dictionary } from "@/i18n/dictionaries";
import { api } from "@/lib/api/browser";

/** Ученик открывает задание по коду (ADR-0095). Повторный код просто ведёт к тому же заданию. */
export function JoinAssignment({ t, locale, initialCode = "" }: { t: Dictionary["assignments"]; locale: string; initialCode?: string }) {
  const router = useRouter();
  const id = useId();
  const [code, setCode] = useState(initialCode);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const response = await api("POST", "/student/assignments/join", { code });
    if (response.ok) {
      const { id: assignmentId } = (await response.json()) as { id: string };
      router.push(`/${locale}/student/assignments/${assignmentId}`);
      return;
    }
    setBusy(false);
    setError(await assignmentError(response, t));
  }

  return (
    <form onSubmit={submit} className="space-y-3" data-testid="join-assignment">
      <label htmlFor={id} className="text-sm font-medium">
        {t.join.code}
      </label>
      <div className="flex flex-wrap gap-2">
        <input
          id={id}
          required
          maxLength={16}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          placeholder="ABCD-EFGH"
          className="h-11 min-w-0 flex-1 basis-48 rounded-sm border border-input bg-card px-3 font-mono text-base uppercase tracking-widest outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
          value={code}
          onChange={(e) => setCode(e.target.value)}
        />
        <Button type="submit" className="h-11" disabled={busy || code.trim() === ""}>
          {t.join.open}
        </Button>
      </div>
      {error ? <StatePanel variant="error" title={error} /> : null}
    </form>
  );
}
