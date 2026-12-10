"use client";

import { Download, FileSpreadsheet, RotateCcw, Upload } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { StatePanel } from "@/components/state-panel";
import { Button } from "@/components/ui/button";
import type { Dictionary } from "@/i18n/dictionaries";
import type { Schemas } from "@/lib/api/browser";
import { fmt, formatDateTime } from "@/lib/format";
import { classJoinLink, inviteLink, toCsv } from "@/lib/organizations";

type T = Dictionary["roster"];
type Kind = "teachers" | "students";
type Report = Schemas["ImportReport"];

const MAX_BYTES = 1024 * 1024;

function saveFile(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}

/**
 * Импорт списка (ADR-0085): файл → предпросмотр без записи → подтверждение → коды одной транзакцией → таблица для раздачи.
 * Аккаунтов импорт не создаёт. Права проверяет сервер; `kinds` — только то, что этому сотруднику показать.
 */
export function RosterImport({ t, orgId, locale, kinds }: { t: T; orgId: string; locale: string; kinds: Kind[] }) {
  const router = useRouter();
  const [kind, setKind] = useState<Kind>(kinds[0]);
  const [file, setFile] = useState<File | null>(null);
  const [report, setReport] = useState<Report | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [inputKey, setInputKey] = useState(0);
  const errors = t.errors as Record<string, string>;
  const cols = t.col;
  const third = kind === "teachers" ? cols.email : cols.className;

  function reset(nextKind: Kind = kind) {
    setKind(nextKind);
    setFile(null);
    setReport(null);
    setError(null);
    setInputKey((k) => k + 1);
  }

  async function send(apply: boolean) {
    if (!file) return;
    if (file.size > MAX_BYTES) {
      setError(errors["import.too_large"]);
      return;
    }

    setBusy(true);
    setError(null);
    const form = new FormData();
    form.append("file", file, file.name);
    let response: Response;
    try {
      response = await fetch(`/api/v1/organizations/${orgId}/import/${kind}?apply=${apply}`, {
        method: "POST",
        headers: { accept: "application/json", "X-EduKit-Csrf": "1" },
        body: form,
        credentials: "same-origin",
        cache: "no-store",
      });
    } catch {
      response = Response.json({ code: "api.unreachable" }, { status: 503 });
    }

    setBusy(false);
    if (response.ok) {
      setReport((await response.json()) as Report);
      if (apply) router.refresh();
      return;
    }

    let code: string | undefined;
    try {
      code = ((await response.json()) as { code?: string }).code;
    } catch {
      // тело не JSON — общий текст
    }

    setError((code && errors[code]) || (response.status === 403 ? errors.forbidden : errors.failed));
    if (code === "import.conflict") setReport(null);
  }

  function check(e: FormEvent) {
    e.preventDefault();
    void send(false);
  }

  function template() {
    saveFile(`edukit-${kind}.csv`, toCsv([[cols.lastName, cols.firstName, third], t.example[kind]]));
  }

  function downloadCodes() {
    if (!report) return;
    const origin = window.location.origin;
    const rows = report.rows
      .filter((r) => r.code)
      .map((r) => [r.lastName, r.firstName, (kind === "teachers" ? r.email : r.className) ?? "", r.code!, kind === "teachers" ? inviteLink(origin, locale, r.code!) : classJoinLink(origin, locale, r.code!)]);
    saveFile(`edukit-${kind}-codes.csv`, toCsv([[cols.lastName, cols.firstName, third, cols.code, cols.link], ...rows]));
  }

  const applied = report?.applied === true;
  const ready = Number(report?.ready ?? 0);
  return (
    <section className="space-y-4 border border-border bg-card p-5" aria-labelledby="roster-title" data-testid="roster-import">
      <div className="space-y-1">
        <h3 id="roster-title" className="font-semibold">
          {t.title}
        </h3>
        <p className="max-w-prose text-sm text-muted-foreground">{t.intro}</p>
      </div>

      {kinds.length > 1 ? (
        <fieldset className="flex flex-wrap gap-2">
          <legend className="mb-1.5 text-sm font-medium">{t.kindLabel}</legend>
          {kinds.map((k) => (
            <label key={k} className={`flex min-h-10 cursor-pointer items-center gap-2 border px-3 text-sm ${kind === k ? "border-primary bg-primary/5" : "border-border"}`}>
              <input type="radio" name="roster-kind" value={k} checked={kind === k} onChange={() => reset(k)} disabled={busy} />
              {t.kinds[k]}
            </label>
          ))}
        </fieldset>
      ) : null}

      <p className="text-sm">{t.hint[kind]}</p>

      {applied ? null : (
        <form onSubmit={check} className="flex flex-wrap items-end gap-2">
          <label className="grid min-w-60 flex-1 gap-1.5 text-sm font-medium">
            {t.file}
            <input
              key={inputKey}
              type="file"
              accept=".xlsx,.csv,.txt,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              onChange={(e) => {
                setFile(e.target.files?.[0] ?? null);
                setReport(null);
                setError(null);
              }}
              className="w-full text-sm file:mr-3 file:h-10 file:cursor-pointer file:rounded-sm file:border file:border-input file:bg-background file:px-3 file:text-sm"
              data-testid="roster-file"
            />
          </label>
          <Button type="submit" disabled={busy || !file} data-testid="roster-check">
            <Upload aria-hidden />
            {t.check}
          </Button>
          <Button type="button" variant="outline" onClick={template}>
            <FileSpreadsheet aria-hidden />
            {t.template}
          </Button>
        </form>
      )}

      {error ? <StatePanel variant="error" title={error} /> : null}

      {report ? (
        <div className="space-y-3" data-testid="roster-report">
          {applied ? (
            <StatePanel variant="success" title={fmt(t.applied, { count: String(report.ready), date: report.expiresAt ? formatDateTime(report.expiresAt, locale) : "—" })} />
          ) : (
            <p role="status" className="font-medium">
              {fmt(t.summary, { ready: String(report.ready), skipped: String(report.skipped), errors: String(report.errors) })}
            </p>
          )}
          {!applied && report.newClasses.length > 0 ? <p className="text-sm">{fmt(t.newClasses, { classes: report.newClasses.join(", ") })}</p> : null}
          {!applied && ready === 0 ? <StatePanel variant="empty" title={t.nothing} /> : null}

          <div className="max-h-[28rem] overflow-auto border border-border">
            <table className="w-full min-w-[36rem] text-left text-sm">
              <thead className="sticky top-0 bg-muted">
                <tr>
                  <th scope="col" className="px-3 py-2 font-medium">{cols.line}</th>
                  <th scope="col" className="px-3 py-2 font-medium">{cols.lastName}</th>
                  <th scope="col" className="px-3 py-2 font-medium">{cols.firstName}</th>
                  <th scope="col" className="px-3 py-2 font-medium">{third}</th>
                  <th scope="col" className="px-3 py-2 font-medium">{applied ? cols.code : cols.status}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {report.rows.map((r) => (
                  <tr key={String(r.line)} className={r.status === "error" ? "bg-destructive/5" : undefined}>
                    <td className="px-3 py-2 text-muted-foreground">{String(r.line)}</td>
                    <td className="px-3 py-2">{r.lastName}</td>
                    <td className="px-3 py-2">{r.firstName}</td>
                    <td className="px-3 py-2">
                      {(kind === "teachers" ? r.email : r.className) ?? ""}
                      {r.newClass && r.status === "ok" ? <span className="ml-2 text-xs text-primary">{t.newClass}</span> : null}
                    </td>
                    <td className="px-3 py-2">
                      {r.code ? (
                        <span className="font-mono tracking-wider">{r.code}</span>
                      ) : (
                        <span className={r.status === "error" ? "text-destructive" : r.status === "skip" ? "text-muted-foreground" : "text-success"}>
                          {(t.statuses as Record<string, string>)[r.status] ?? r.status}
                          {r.reason ? ` — ${(t.reasons as Record<string, string>)[r.reason] ?? r.reason}` : ""}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap gap-2">
            {applied ? (
              <Button onClick={downloadCodes} data-testid="roster-download">
                <Download aria-hidden />
                {t.download}
              </Button>
            ) : ready > 0 ? (
              <Button onClick={() => void send(true)} disabled={busy} data-testid="roster-apply">
                {fmt(t.apply, { count: String(report.ready) })}
              </Button>
            ) : null}
            <Button variant="outline" onClick={() => reset()} disabled={busy}>
              <RotateCcw aria-hidden />
              {t.again}
            </Button>
          </div>
        </div>
      ) : null}
    </section>
  );
}
