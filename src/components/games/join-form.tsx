"use client";

import { LogIn } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import type { Dictionary } from "@/i18n/dictionaries";
import type { Locale } from "@/i18n/config";
import { api } from "@/lib/api/browser";
import { fmt } from "@/lib/format";
import { nicknameError, PIN_PATTERN, QUIZ_LIMITS, saveToken } from "@/lib/games";

type T = Dictionary["games"]["play"];

const fieldClass =
  "h-12 w-full rounded-sm border border-input bg-card px-3 text-lg outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive";

/** Вход в игру по PIN с ником (решение владельца: ник вводит игрок). Токен участника хранится только во вкладке. */
export function JoinForm({ locale, t, initialPin }: { locale: Locale; t: T; initialPin: string }) {
  const router = useRouter();
  const [pin, setPin] = useState(initialPin);
  const [nickname, setNickname] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ field: "pin" | "nickname" | "form"; text: string } | null>(null);
  // Комната просит выбрать команду (ADR-0076): сколько команд, сообщает сервер на первую попытку входа.
  const [teams, setTeams] = useState(0);
  const [team, setTeam] = useState<number | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const cleanPin = pin.replace(/\s/g, "");
    if (!PIN_PATTERN.test(cleanPin)) return setError({ field: "pin", text: t.errors.pin });
    const nickError = nicknameError(nickname);
    if (nickError) return setError({ field: "nickname", text: t.errors[nickError] });
    if (teams > 0 && team === null) return setError({ field: "form", text: t.errors.team });
    setBusy(true);
    setError(null);
    const response = await api("POST", "/game-sessions/join", { pin: cleanPin, nickname: nickname.trim(), team: team ?? undefined });
    if (response.ok) {
      const joined = (await response.json()) as { sessionId: string; token: string };
      saveToken(joined.sessionId, joined.token);
      router.push(`/${locale}/play/${joined.sessionId}`);
      return;
    }
    setBusy(false);
    const problem = (await response.json().catch(() => ({}))) as { code?: string; errors?: Record<string, string[]>; teams?: number };
    if (problem.code === "game.team_required" && problem.teams) {
      setTeams(problem.teams);
      return setError({ field: "form", text: t.errors.team });
    }
    const nick = problem.errors?.nickname?.[0];
    if (nick === "taken") setError({ field: "nickname", text: t.errors.taken });
    else if (nick) setError({ field: "nickname", text: t.errors.invalid });
    else if (problem.errors?.pin) setError({ field: "pin", text: t.errors.pin });
    else if (response.status === 429) setError({ field: "form", text: t.errors.tooMany });
    else {
      const byCode: Record<string, string> = {
        "game.pin_not_found": t.errors.pinNotFound,
        "game.locked": t.errors.locked,
        "game.full": t.errors.full,
        "game.login_required": t.errors.loginRequired,
      };
      setError({ field: problem.code === "game.pin_not_found" ? "pin" : "form", text: byCode[problem.code ?? ""] ?? t.errors.failed });
    }
  }

  return (
    <form onSubmit={submit} className="space-y-5" noValidate>
      <div className="space-y-1">
        <label htmlFor="pin" className="text-sm font-medium">
          {t.pin}
        </label>
        <input
          id="pin"
          className={`${fieldClass} font-mono tracking-[0.3em]`}
          inputMode="numeric"
          autoComplete="off"
          maxLength={7}
          placeholder={t.pinPlaceholder}
          value={pin}
          aria-invalid={error?.field === "pin"}
          aria-describedby={error?.field === "pin" ? "join-error" : undefined}
          onChange={(e) => setPin(e.target.value.replace(/[^\d\s]/g, ""))}
        />
      </div>
      <div className="space-y-1">
        <label htmlFor="nickname" className="text-sm font-medium">
          {t.nickname}
        </label>
        <input
          id="nickname"
          className={fieldClass}
          autoComplete="off"
          maxLength={QUIZ_LIMITS.maxNickname}
          value={nickname}
          aria-invalid={error?.field === "nickname"}
          aria-describedby={error?.field === "nickname" ? "join-error nickname-hint" : "nickname-hint"}
          onChange={(e) => setNickname(e.target.value)}
        />
        <p id="nickname-hint" className="text-xs text-muted-foreground">
          {t.nicknameHint}
        </p>
      </div>
      {teams > 0 ? (
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">{t.chooseTeam}</legend>
          <div className="grid grid-cols-2 gap-2">
            {Array.from({ length: teams }, (_, i) => (
              <label key={i} className={`flex min-h-12 items-center gap-2 border-2 px-3 ${team === i ? "border-primary bg-primary/10" : "border-border"}`}>
                <input type="radio" name="team" className="size-4 accent-primary" checked={team === i} onChange={() => setTeam(i)} />
                {fmt(t.team, { n: String(i + 1) })}
              </label>
            ))}
          </div>
        </fieldset>
      ) : null}
      {error ? (
        <p id="join-error" role="alert" className="text-sm text-destructive">
          {error.text}
        </p>
      ) : null}
      <Button type="submit" size="lg" className="h-12 w-full text-base" disabled={busy}>
        <LogIn aria-hidden />
        {busy ? t.joining : t.join}
      </Button>
    </form>
  );
}
