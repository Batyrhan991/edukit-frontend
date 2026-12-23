"use client";

import { Coins, Lock, Save } from "lucide-react";
import { useState } from "react";
import { StatePanel } from "@/components/state-panel";
import { CharacterAvatar, HAIR_COLOR, SKIN } from "@/components/student/character-avatar";
import { Button } from "@/components/ui/button";
import type { Dictionary } from "@/i18n/dictionaries";
import { api, readProblem, type Schemas } from "@/lib/api/browser";
import { lockedItems, SLOTS } from "@/lib/character";
import { fmt } from "@/lib/format";

/** Персонаж: любую вещь можно примерить; закрытую — открыть за монеты; сохранить — когда всё открыто. */
export function CharacterEditor({ t, initial }: { t: Dictionary["student"]["character"]; initial: Schemas["CharacterView"] }) {
  const [state, setState] = useState(initial);
  const [look, setLook] = useState(initial.look);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const names = t.items as Record<string, string>;
  const coins = Number(state.coins);
  const locked = lockedItems(look, state.items);

  async function send(request: Promise<Response>, done: string) {
    setBusy(true);
    setMessage(null);
    const response = await request;
    setBusy(false);
    if (!response.ok) {
      const { code } = await readProblem(response);
      setMessage({ ok: false, text: (t.errors as Record<string, string>)[code ?? ""] ?? t.errors.failed });
      return;
    }
    // Примерка остаётся: сервер вернул монеты и открытые вещи.
    setState((await response.json()) as Schemas["CharacterView"]);
    setMessage({ ok: true, text: done });
  }

  return (
    <div className="space-y-6" data-testid="character-editor">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">{t.title}</h2>
          <p className="max-w-prose text-sm text-muted-foreground">{t.intro}</p>
        </div>
        <p className="flex items-center gap-2 border border-border bg-card px-3 py-2 font-semibold tabular-nums" data-testid="coins">
          <Coins className="size-4 text-warning" aria-hidden />
          {fmt(t.coins, { n: String(coins) })}
        </p>
      </div>
      <div className="grid gap-6 md:grid-cols-[240px_1fr]">
        <div className="space-y-3 md:sticky md:top-6 md:self-start">
          <CharacterAvatar look={look} label={t.preview} className="mx-auto w-full max-w-[240px] border border-border" />
          {locked.map((item) => {
            const price = Number(item.price);
            return coins >= price ? (
              <Button key={item.id} type="button" variant="outline" className="h-auto min-h-11 w-full whitespace-normal" disabled={busy} onClick={() => void send(api("POST", `/student/character/items/${item.id}/buy`), t.bought)}>
                {fmt(t.buy, { name: names[item.id] ?? item.id, n: String(price) })}
              </Button>
            ) : (
              <p key={item.id} className="border border-border bg-card px-3 py-2 text-sm">
                {names[item.id] ?? item.id}. {fmt(t.need, { n: String(price - coins) })}
              </p>
            );
          })}
          {locked.length > 0 ? <p className="text-sm text-muted-foreground">{t.tryOn}</p> : null}
          <Button type="button" className="h-11 w-full" disabled={busy || locked.length > 0} onClick={() => void send(api("PUT", "/student/character", look), t.saved)}>
            <Save className="size-4" aria-hidden />
            {t.save}
          </Button>
          {message ? (
            message.ok ? (
              <p role="status" className="text-sm text-success">
                {message.text}
              </p>
            ) : (
              <StatePanel variant="error" title={message.text} />
            )
          ) : null}
        </div>
        <div className="min-w-0 space-y-5">
          {SLOTS.map((slot) => (
            <fieldset key={slot}>
              <legend className="text-sm font-medium">{t.slots[slot]}</legend>
              <div className="mt-2 flex flex-wrap gap-2">
                {state.items
                  .filter((i) => i.slot === slot)
                  .map((i) => {
                    const swatch = SKIN[i.id] ?? HAIR_COLOR[i.id];
                    return (
                      <label
                        key={i.id}
                        className="flex min-h-11 cursor-pointer items-center gap-2 border border-input bg-card px-3 text-sm has-checked:border-primary has-checked:bg-muted has-checked:font-semibold has-focus-visible:ring-3 has-focus-visible:ring-ring/50"
                      >
                        <input
                          type="radio"
                          className="sr-only"
                          name={slot}
                          value={i.id}
                          checked={look[slot] === i.id}
                          onChange={() => {
                            setLook({ ...look, [slot]: i.id });
                            setMessage(null);
                          }}
                        />
                        {swatch ? <span className="size-5 rounded-full border border-border" style={{ backgroundColor: swatch }} aria-hidden /> : null}
                        {names[i.id] ?? i.id}
                        {i.owned ? null : (
                          <span className="flex items-center gap-1 text-xs font-normal text-muted-foreground">
                            <Lock className="size-3" aria-hidden />
                            {fmt(t.price, { n: String(i.price) })}
                          </span>
                        )}
                      </label>
                    );
                  })}
              </div>
            </fieldset>
          ))}
        </div>
      </div>
    </div>
  );
}
