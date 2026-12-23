"use client";

import { Paperclip, Send, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { QuizAnswers } from "@/components/assignments/quiz-answers";
import { assignmentError } from "@/components/assignments/assignment-forms";
import { StatePanel } from "@/components/state-panel";
import { Button } from "@/components/ui/button";
import type { Dictionary } from "@/i18n/dictionaries";
import { api, type Schemas } from "@/lib/api/browser";
import type { Answer } from "@/lib/assignment-quiz";
import { MAX_FILES, MAX_FILE_BYTES, fileSize } from "@/lib/assignments";
import { fmt } from "@/lib/format";

type T = Dictionary["assignments"];
type FileItem = { id: string; fileName: string; sizeBytes: number | string };

const SAVE_DELAY_MS = 1200;

/**
 * Ответ ученика (ADR-0089): черновик сохраняется сам через паузу после ввода с номером версии — если работа изменилась в
 * другой вкладке, сервер ответит 409 и ученик обновит страницу. Файлы уходят сразу; «Сдать» — после сохранения.
 * quiz — тест (ADR-0091): вместо текста и файлов сохраняются ответы на вопросы.
 */
export function SubmissionEditor({
  t,
  locale,
  assignmentId,
  initialText,
  initialVersion,
  files,
  quiz,
}: {
  t: T;
  locale: string;
  assignmentId: string;
  initialText: string;
  initialVersion: number;
  files: FileItem[];
  quiz: { labels: Dictionary["quiz"]; questions: Schemas["QuestionView"][]; questionsKey: string; answers: Answer[] } | null;
}) {
  const s = t.student;
  const router = useRouter();
  const id = useId();
  // Черновик — новый объект при каждой правке: «сохранён» значит «тот же объект».
  const [draft, setDraft] = useState({ text: initialText, answers: quiz?.answers ?? [] });
  const [saved, setSaved] = useState(draft);
  const [state, setState] = useState<"idle" | "saving" | "saved" | "stale">("idle");
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const version = useRef(initialVersion);
  const fileInput = useRef<HTMLInputElement>(null);

  async function save(value: typeof draft): Promise<boolean> {
    setState("saving");
    const response = await api("PUT", `/student/assignments/${assignmentId}/submission`, {
      text: value.text,
      version: version.current,
      ...(quiz ? { answers: value.answers, questionsKey: quiz.questionsKey } : {}),
    });
    if (response.ok) {
      version.current = ((await response.json()) as { version: number }).version;
      setSaved(value);
      setState("saved");
      return true;
    }
    if (response.status === 409) {
      const message = await assignmentError(response, t);
      setState(message === t.errors["assignments.stale"] ? "stale" : "idle");
      setError(message);
      return false;
    }
    setState("idle");
    setError(await assignmentError(response, t));
    return false;
  }

  // Автосохранение: через паузу после последней правки.
  useEffect(() => {
    if (draft === saved || state === "stale") return;
    const timer = setTimeout(() => void save(draft), SAVE_DELAY_MS);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- save читает свежие значения через ref и аргумент
  }, [draft, saved, state]);

  async function upload(file: File) {
    setError(null);
    if (file.size > MAX_FILE_BYTES) {
      setError(t.errors["files.too_large"]);
      return;
    }
    setUploading(file.name);
    const form = new FormData();
    form.append("file", file, file.name);
    let response: Response;
    try {
      response = await fetch(`/api/v1/student/assignments/${assignmentId}/files`, {
        method: "POST",
        headers: { accept: "application/json", "X-EduKit-Csrf": "1" },
        body: form,
        credentials: "same-origin",
        cache: "no-store",
      });
    } catch {
      response = Response.json({ code: "api.unreachable" }, { status: 503 });
    }
    setUploading(null);
    if (fileInput.current) fileInput.current.value = "";
    if (!response.ok) {
      setError(await assignmentError(response, t));
      return;
    }
    router.refresh();
  }

  async function removeFile(file: FileItem) {
    setError(null);
    const response = await api("DELETE", `/student/assignments/${assignmentId}/files/${file.id}`);
    if (!response.ok) {
      setError(await assignmentError(response, t));
      return;
    }
    router.refresh();
  }

  async function submit() {
    setError(null);
    setBusy(true);
    if (draft !== saved && !(await save(draft))) {
      setBusy(false);
      return;
    }
    const response = await api("POST", `/student/assignments/${assignmentId}/submit`, { version: version.current });
    setBusy(false);
    if (!response.ok) {
      setError(await assignmentError(response, t));
      return;
    }
    router.refresh();
  }

  return (
    <div className="space-y-4" data-testid="submission-editor">
      <div className="space-y-1">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          {quiz ? (
            <h2 className="font-medium">{t.test.title}</h2>
          ) : (
            <label htmlFor={`${id}-text`} className="font-medium">
              {s.yourAnswer}
            </label>
          )}
          <span role="status" className="text-xs text-muted-foreground">
            {state === "saving" ? s.saving : state === "saved" && draft === saved ? s.savedDraft : ""}
          </span>
        </div>
        {quiz ? (
          <QuizAnswers t={t.test} labels={quiz.labels} questions={quiz.questions} answers={draft.answers} disabled={state === "stale"} onChange={(answers) => setDraft({ ...draft, answers })} />
        ) : (
          <textarea
            id={`${id}-text`}
            className="min-h-48 w-full rounded-sm border border-input bg-card px-3 py-2 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
            value={draft.text}
            maxLength={50000}
            placeholder={s.placeholder}
            disabled={state === "stale"}
            onChange={(e) => setDraft({ ...draft, text: e.target.value })}
          />
        )}
      </div>
      {state === "stale" ? (
        <StatePanel variant="error" title={s.stale}>
          <Button type="button" variant="outline" onClick={() => window.location.reload()}>
            {s.reload}
          </Button>
        </StatePanel>
      ) : null}

      {quiz ? null : (
        <div className="space-y-2">
          <h3 className="font-medium">{t.filesTitle}</h3>
          {files.length > 0 ? (
            <ul className="divide-y divide-border border border-border">
              {files.map((f) => (
                <li key={f.id} className="flex items-center gap-2 px-3 py-1">
                  <a className="min-w-0 flex-1 truncate text-primary underline-offset-4 hover:underline" href={`/api/v1/student/assignments/${assignmentId}/files/${f.id}`} download={f.fileName}>
                    {f.fileName}
                  </a>
                  <span className="text-xs text-muted-foreground">{fileSize(Number(f.sizeBytes), locale)}</span>
                  <Button type="button" variant="ghost" size="icon" aria-label={fmt(s.removeFile, { name: f.fileName })} onClick={() => removeFile(f)}>
                    <X className="size-4" aria-hidden />
                  </Button>
                </li>
              ))}
            </ul>
          ) : null}
          {files.length < MAX_FILES ? (
            <div className="space-y-1">
              <input
                ref={fileInput}
                id={`${id}-file`}
                type="file"
                className="sr-only"
                accept=".pdf,.docx,.xlsx,.pptx,.jpg,.jpeg,.png,.txt,.md,.csv,.py,.cs,.java,.js,.ts,.c,.cpp,.h,.hpp,.pas,.html,.css,.json,.sql,.xml,.kt,.go,.rb,.php"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void upload(file);
                }}
              />
              <Button type="button" variant="outline" disabled={uploading !== null} onClick={() => fileInput.current?.click()}>
                <Paperclip className="size-4" aria-hidden />
                {uploading ? fmt(s.uploading, { name: uploading }) : s.attach}
              </Button>
              <p className="text-xs text-muted-foreground">{s.fileHint}</p>
            </div>
          ) : null}
        </div>
      )}

      {error && state !== "stale" ? <StatePanel variant="error" title={error} /> : null}
      <Button type="button" size="lg" onClick={submit} disabled={busy || state === "stale" || uploading !== null} data-testid="submit-work">
        <Send className="size-4" aria-hidden />
        {s.submit}
      </Button>
    </div>
  );
}
