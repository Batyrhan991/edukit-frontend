import "server-only";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { cache } from "react";
import createClient from "openapi-fetch";
import type { components, paths } from "./schema";

export type SystemInfo = components["schemas"]["SystemInfoResponse"];
export type Me = components["schemas"]["MeResponse"];
export type Session = components["schemas"]["SessionResponse"];
export type MfaStatus = components["schemas"]["MfaStatusResponse"];
export type SignInMethods = components["schemas"]["SignInMethodsResponse"];
export type Credits = components["schemas"]["CreditBalanceResponse"];
export type DocumentData = components["schemas"]["DocumentResponse"];
export type DocumentListItem = components["schemas"]["DocumentListItem"];
export type DocumentPage = components["schemas"]["DocumentPage"];
export type AdminOverview = components["schemas"]["AdminOverviewResponse"];
export type AuditEntry = components["schemas"]["AuditEntryResponse"];
export type LibraryPage = components["schemas"]["LibraryPage"];
export type LibraryItem = components["schemas"]["LibraryItemResponse"];
export type MyLibraryItem = components["schemas"]["MyLibraryItem"];
export type ModerationItem = components["schemas"]["ModerationItem"];
export type Plans = components["schemas"]["PlansResponse"];
export type Subscription = components["schemas"]["SubscriptionResponse"];
export type Payment = components["schemas"]["PaymentResponse"];
export type PromoCode = components["schemas"]["PromoCodeResponse"];
export type AiBudget = components["schemas"]["AiBudgetResponse"];
export type GameData = components["schemas"]["GameResponse"];
export type GamePage = components["schemas"]["GamePage"];
export type GameSessionListItem = components["schemas"]["GameSessionListItem"];
export type GameResults = components["schemas"]["GameResults"];

const SESSION_COOKIE = "edukit_session";

/**
 * Серверный клиент EduKit API. Адрес задаётся переменной EDUKIT_API_URL (см. .env.example).
 * Типы генерируются из contracts/openapi.json командой `npm run api:generate`.
 */
function apiClient(sessionToken?: string) {
  return createClient<paths>({
    baseUrl: process.env.EDUKIT_API_URL ?? "http://localhost:5080",
    headers: sessionToken ? { cookie: `${SESSION_COOKIE}=${sessionToken}` } : undefined,
  });
}

export type ApiResult<T> =
  | { ok: true; data: T }
  | { ok: false; reason: "unreachable" | "unauthorized" | "forbidden" | "disabled" | "error"; status?: number };

async function call<T>(request: () => Promise<{ data?: T; response: Response }>): Promise<ApiResult<T>> {
  try {
    const { data, response } = await request();
    if (data !== undefined && response.ok) return { ok: true, data };
    if (response.status === 401) return { ok: false, reason: "unauthorized", status: 401 };
    if (response.status === 403) return { ok: false, reason: "forbidden", status: 403 };
    if (response.status === 404) return { ok: false, reason: "disabled", status: 404 };
    return { ok: false, reason: "error", status: response.status };
  } catch {
    return { ok: false, reason: "unreachable" };
  }
}

/** Cookie сессии текущего запроса (читается только на сервере; в браузере она HttpOnly). */
/** Есть ли cookie сессии — только для вида шапки; права и действительность сессии проверяет API. */
export async function hasSessionCookie(): Promise<boolean> {
  return (await sessionToken()) !== undefined;
}

async function sessionToken(): Promise<string | undefined> {
  return (await cookies()).get(SESSION_COOKIE)?.value;
}

export const getSystemInfo = cache(async function getSystemInfo(): Promise<ApiResult<SystemInfo>> {
  await connection(); // данные на момент запроса, а не замороженные при сборке сайта
  return call(() => apiClient().GET("/api/v1/system/info", { signal: AbortSignal.timeout(5000) }));
});

/** Один запрос /me на отрисовку страницы: его читают и каркас кабинета, и сама страница. */
export const getMe = cache(async function getMe(): Promise<ApiResult<Me>> {
  const token = await sessionToken();
  if (!token) return { ok: false, reason: "unauthorized", status: 401 };
  return call(() => apiClient(token).GET("/api/v1/me", { signal: AbortSignal.timeout(5000) }));
});

export async function getSessions(): Promise<ApiResult<Session[]>> {
  const token = await sessionToken();
  if (!token) return { ok: false, reason: "unauthorized", status: 401 };
  return call(() => apiClient(token).GET("/api/v1/sessions", { signal: AbortSignal.timeout(5000) }));
}

/** Включённые способы входа. При недоступном API кнопку Google не показываем. */
export async function getAuthProviders(): Promise<{ google: boolean }> {
  // Без этого страница входа собиралась заранее: если API во время сборки не работал, кнопка Google пропадала навсегда.
  await connection();
  const result = await call(() => apiClient().GET("/api/v1/auth/providers", { signal: AbortSignal.timeout(5000) }));
  return { google: result.ok && result.data.google };
}

export async function getMfaStatus(): Promise<ApiResult<MfaStatus>> {
  const token = await sessionToken();
  if (!token) return { ok: false, reason: "unauthorized", status: 401 };
  return call(() => apiClient(token).GET("/api/v1/account/mfa", { signal: AbortSignal.timeout(5000) }));
}

export async function getSignInMethods(): Promise<ApiResult<SignInMethods>> {
  const token = await sessionToken();
  if (!token) return { ok: false, reason: "unauthorized", status: 401 };
  return call(() => apiClient(token).GET("/api/v1/account/sign-in-methods", { signal: AbortSignal.timeout(5000) }));
}

export const getCredits = cache(async function getCredits(): Promise<ApiResult<Credits>> {
  const token = await sessionToken();
  if (!token) return { ok: false, reason: "unauthorized", status: 401 };
  return call(() => apiClient(token).GET("/api/v1/credits", { signal: AbortSignal.timeout(5000) }));
});

/** Личная библиотека: поиск по названию, фильтр по виду, страница (offset/limit до 100). */
export async function listDocuments(query: { q?: string; kind?: "ksp" | "sor" | "ktp" | "test" | "worksheet" | "homework" | "lecture" | "lab" | "methodical" | "tickets" | "presentation" | "text"; offset?: number; limit?: number } = {}): Promise<ApiResult<DocumentPage>> {
  const token = await sessionToken();
  if (!token) return { ok: false, reason: "unauthorized", status: 401 };
  return call(() => apiClient(token).GET("/api/v1/documents", { params: { query }, signal: AbortSignal.timeout(5000) }));
}

export async function getDocument(id: string): Promise<ApiResult<DocumentData>> {
  const token = await sessionToken();
  if (!token) return { ok: false, reason: "unauthorized", status: 401 };
  return call(() => apiClient(token).GET("/api/v1/documents/{id}", { params: { path: { id } }, signal: AbortSignal.timeout(5000) }));
}

export async function listGames(): Promise<ApiResult<GamePage>> {
  const token = await sessionToken();
  if (!token) return { ok: false, reason: "unauthorized", status: 401 };
  return call(() => apiClient(token).GET("/api/v1/games", { params: { query: { limit: 100 } }, signal: AbortSignal.timeout(5000) }));
}

export async function getGame(id: string): Promise<ApiResult<GameData>> {
  const token = await sessionToken();
  if (!token) return { ok: false, reason: "unauthorized", status: 401 };
  return call(() => apiClient(token).GET("/api/v1/games/{id}", { params: { path: { id } }, signal: AbortSignal.timeout(5000) }));
}

export async function listGameSessions(): Promise<ApiResult<GameSessionListItem[]>> {
  const token = await sessionToken();
  if (!token) return { ok: false, reason: "unauthorized", status: 401 };
  return call(() => apiClient(token).GET("/api/v1/game-sessions", { signal: AbortSignal.timeout(5000) }));
}

/** Снимок комнаты для учителя (для первого показа экрана; дальше — обновления в браузере). */
export async function getGameSession(id: string): Promise<ApiResult<unknown>> {
  const token = await sessionToken();
  if (!token) return { ok: false, reason: "unauthorized", status: 401 };
  return call(() => apiClient(token).GET("/api/v1/game-sessions/{id}", { params: { path: { id } }, signal: AbortSignal.timeout(5000) }));
}

export async function getGameResults(id: string): Promise<ApiResult<GameResults>> {
  const token = await sessionToken();
  if (!token) return { ok: false, reason: "unauthorized", status: 401 };
  return call(() => apiClient(token).GET("/api/v1/game-sessions/{id}/results", { params: { path: { id } }, signal: AbortSignal.timeout(5000) }));
}

export async function getAdminOverview(): Promise<ApiResult<AdminOverview>> {
  const token = await sessionToken();
  if (!token) return { ok: false, reason: "unauthorized", status: 401 };
  return call(() => apiClient(token).GET("/api/v1/admin/overview", { signal: AbortSignal.timeout(5000) }));
}

export async function getAuditLog(limit = 50): Promise<ApiResult<AuditEntry[]>> {
  const token = await sessionToken();
  if (!token) return { ok: false, reason: "unauthorized", status: 401 };
  return call(() => apiClient(token).GET("/api/v1/admin/audit", { params: { query: { limit } }, signal: AbortSignal.timeout(5000) }));
}

/** Общая библиотека (ADR-0060): только опубликованное; поиск, вид, страница (limit до 50). */
export async function browseLibrary(query: { q?: string; kind?: string; offset?: number; limit?: number } = {}): Promise<ApiResult<LibraryPage>> {
  const token = await sessionToken();
  if (!token) return { ok: false, reason: "unauthorized", status: 401 };
  return call(() => apiClient(token).GET("/api/v1/library", { params: { query }, signal: AbortSignal.timeout(5000) }));
}

export async function myLibraryItems(): Promise<ApiResult<MyLibraryItem[]>> {
  const token = await sessionToken();
  if (!token) return { ok: false, reason: "unauthorized", status: 401 };
  return call(() => apiClient(token).GET("/api/v1/library/mine", { signal: AbortSignal.timeout(5000) }));
}

export async function getLibraryItem(id: string): Promise<ApiResult<LibraryItem>> {
  const token = await sessionToken();
  if (!token) return { ok: false, reason: "unauthorized", status: 401 };
  return call(() => apiClient(token).GET("/api/v1/library/{id}", { params: { path: { id } }, signal: AbortSignal.timeout(5000) }));
}

export async function getModerationQueue(status: "review" | "removed" = "review"): Promise<ApiResult<ModerationItem[]>> {
  const token = await sessionToken();
  if (!token) return { ok: false, reason: "unauthorized", status: 401 };
  return call(() => apiClient(token).GET("/api/v1/admin/library", { params: { query: { status } }, signal: AbortSignal.timeout(5000) }));
}

/** Тарифы (ADR-0062): цены и кредиты; доступно без входа. Модуль billing выключен — reason "disabled". */
export async function getPlans(): Promise<ApiResult<Plans>> {
  await connection();
  return call(() => apiClient(undefined).GET("/api/v1/billing/plans", { signal: AbortSignal.timeout(5000) }));
}

export async function getSubscription(): Promise<ApiResult<Subscription>> {
  const token = await sessionToken();
  if (!token) return { ok: false, reason: "unauthorized", status: 401 };
  return call(() => apiClient(token).GET("/api/v1/billing/subscription", { signal: AbortSignal.timeout(5000) }));
}

export async function listPayments(): Promise<ApiResult<Payment[]>> {
  const token = await sessionToken();
  if (!token) return { ok: false, reason: "unauthorized", status: 401 };
  return call(() => apiClient(token).GET("/api/v1/billing/payments", { signal: AbortSignal.timeout(5000) }));
}

export async function getPayment(id: string): Promise<ApiResult<Payment>> {
  const token = await sessionToken();
  if (!token) return { ok: false, reason: "unauthorized", status: 401 };
  return call(() => apiClient(token).GET("/api/v1/billing/payments/{id}", { params: { path: { id } }, signal: AbortSignal.timeout(5000) }));
}

export async function getPromoCodes(): Promise<ApiResult<PromoCode[]>> {
  const token = await sessionToken();
  if (!token) return { ok: false, reason: "unauthorized", status: 401 };
  return call(() => apiClient(token).GET("/api/v1/admin/billing/promo-codes", { signal: AbortSignal.timeout(5000) }));
}

/** Общий бюджет AI за месяц (ADR-0063), только администратор. */
export async function getAiBudget(): Promise<ApiResult<AiBudget>> {
  const token = await sessionToken();
  if (!token) return { ok: false, reason: "unauthorized", status: 401 };
  return call(() => apiClient(token).GET("/api/v1/admin/ai-budget", { signal: AbortSignal.timeout(5000) }));
}

export type AssignmentSummary = components["schemas"]["AssignmentSummary"];
export type SubmissionRow = components["schemas"]["SubmissionRow"];
export type SubmissionView = components["schemas"]["SubmissionView"];
export type StudentAssignment = components["schemas"]["StudentAssignmentView"];
export type StudentAssignmentDetail = components["schemas"]["StudentAssignmentDetail"];

/** Задания учителя (ADR-0089, ADR-0095): только свои. */
export async function getAssignments(): Promise<ApiResult<AssignmentSummary[]>> {
  const token = await sessionToken();
  if (!token) return { ok: false, reason: "unauthorized", status: 401 };
  return call(() => apiClient(token).GET("/api/v1/assignments", { signal: AbortSignal.timeout(5000) }));
}

export async function getAssignment(assignmentId: string): Promise<ApiResult<AssignmentSummary>> {
  const token = await sessionToken();
  if (!token) return { ok: false, reason: "unauthorized", status: 401 };
  return call(() => apiClient(token).GET("/api/v1/assignments/{assignmentId}", { params: { path: { assignmentId } }, signal: AbortSignal.timeout(5000) }));
}

export async function getSubmissions(assignmentId: string): Promise<ApiResult<SubmissionRow[]>> {
  const token = await sessionToken();
  if (!token) return { ok: false, reason: "unauthorized", status: 401 };
  return call(() => apiClient(token).GET("/api/v1/assignments/{assignmentId}/submissions", { params: { path: { assignmentId } }, signal: AbortSignal.timeout(5000) }));
}

export async function getSubmission(assignmentId: string, studentId: string): Promise<ApiResult<SubmissionView>> {
  const token = await sessionToken();
  if (!token) return { ok: false, reason: "unauthorized", status: 401 };
  return call(() =>
    apiClient(token).GET("/api/v1/assignments/{assignmentId}/submissions/{studentId}", { params: { path: { assignmentId, studentId } }, signal: AbortSignal.timeout(5000) }),
  );
}

/** AI-запрос текущего пользователя; чужой — 404. */
export async function getGeneration(id: string): Promise<ApiResult<components["schemas"]["GenerationResponse"]>> {
  const token = await sessionToken();
  if (!token) return { ok: false, reason: "unauthorized", status: 401 };
  return call(() => apiClient(token).GET("/api/v1/generations/{id}", { params: { path: { id } }, signal: AbortSignal.timeout(5000) }));
}

export async function getMyAssignments(): Promise<ApiResult<StudentAssignment[]>> {
  const token = await sessionToken();
  if (!token) return { ok: false, reason: "unauthorized", status: 401 };
  return call(() => apiClient(token).GET("/api/v1/student/assignments", { signal: AbortSignal.timeout(5000) }));
}

export async function getMyAssignment(assignmentId: string): Promise<ApiResult<StudentAssignmentDetail>> {
  const token = await sessionToken();
  if (!token) return { ok: false, reason: "unauthorized", status: 401 };
  return call(() => apiClient(token).GET("/api/v1/student/assignments/{assignmentId}", { params: { path: { assignmentId } }, signal: AbortSignal.timeout(5000) }));
}

export type StudentGame = components["schemas"]["StudentGameView"];
export type Character = components["schemas"]["CharacterView"];
export type AdminMember = components["schemas"]["AdminMemberResponse"];

/** История игр ученика за 30 дней (ADR-0097). */
export async function getMyGames(): Promise<ApiResult<StudentGame[]>> {
  const token = await sessionToken();
  if (!token) return { ok: false, reason: "unauthorized", status: 401 };
  return call(() => apiClient(token).GET("/api/v1/student/games", { signal: AbortSignal.timeout(5000) }));
}

export async function getMyCharacter(): Promise<ApiResult<Character>> {
  const token = await sessionToken();
  if (!token) return { ok: false, reason: "unauthorized", status: 401 };
  return call(() => apiClient(token).GET("/api/v1/student/character", { signal: AbortSignal.timeout(5000) }));
}

/** Администраторы (ADR-0096): видит только главный. */
export async function getAdmins(): Promise<ApiResult<AdminMember[]>> {
  const token = await sessionToken();
  if (!token) return { ok: false, reason: "unauthorized", status: 401 };
  return call(() => apiClient(token).GET("/api/v1/admin/admins", { signal: AbortSignal.timeout(5000) }));
}
