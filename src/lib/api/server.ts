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

export type MyOrganizations = components["schemas"]["MyOrganizationsResponse"];
export type OrgMember = components["schemas"]["OrgMemberView"];
export type OrgInvite = components["schemas"]["OrgInviteView"];
export type OrgAdminItem = components["schemas"]["OrgAdminView"];

/** Мои учреждения и заявки (ADR-0083). Модуль выключен — reason "disabled". */
export async function getMyOrganizations(): Promise<ApiResult<MyOrganizations>> {
  const token = await sessionToken();
  if (!token) return { ok: false, reason: "unauthorized", status: 401 };
  return call(() => apiClient(token).GET("/api/v1/organizations/mine", { signal: AbortSignal.timeout(5000) }));
}

export async function getOrgMembers(id: string): Promise<ApiResult<OrgMember[]>> {
  const token = await sessionToken();
  if (!token) return { ok: false, reason: "unauthorized", status: 401 };
  return call(() => apiClient(token).GET("/api/v1/organizations/{id}/members", { params: { path: { id } }, signal: AbortSignal.timeout(5000) }));
}

export async function getOrgInvites(id: string): Promise<ApiResult<OrgInvite[]>> {
  const token = await sessionToken();
  if (!token) return { ok: false, reason: "unauthorized", status: 401 };
  return call(() => apiClient(token).GET("/api/v1/organizations/{id}/invites", { params: { path: { id } }, signal: AbortSignal.timeout(5000) }));
}

export async function getAdminOrganizations(status: "pending" | "active" | "rejected"): Promise<ApiResult<OrgAdminItem[]>> {
  const token = await sessionToken();
  if (!token) return { ok: false, reason: "unauthorized", status: 401 };
  return call(() => apiClient(token).GET("/api/v1/admin/organizations", { params: { query: { status } }, signal: AbortSignal.timeout(5000) }));
}

export type SchoolClassItem = components["schemas"]["ClassView"];
export type ClassStudentItem = components["schemas"]["ClassStudentView"];
export type ClassInviteItem = components["schemas"]["ClassInviteView"];
export type ClassRequestItem = components["schemas"]["JoinRequestView"];
export type StudentClassItem = components["schemas"]["StudentClassView"];

/** Классы учреждения (ADR-0084): директор и завуч — все, учитель — свои. */
export async function getOrgClasses(id: string, archived = false): Promise<ApiResult<SchoolClassItem[]>> {
  const token = await sessionToken();
  if (!token) return { ok: false, reason: "unauthorized", status: 401 };
  return call(() => apiClient(token).GET("/api/v1/organizations/{id}/classes", { params: { path: { id }, query: { archived } }, signal: AbortSignal.timeout(5000) }));
}

export async function getClassStudents(id: string, classId: string): Promise<ApiResult<ClassStudentItem[]>> {
  const token = await sessionToken();
  if (!token) return { ok: false, reason: "unauthorized", status: 401 };
  return call(() => apiClient(token).GET("/api/v1/organizations/{id}/classes/{classId}/students", { params: { path: { id, classId } }, signal: AbortSignal.timeout(5000) }));
}

export async function getClassInvites(id: string, classId: string): Promise<ApiResult<ClassInviteItem[]>> {
  const token = await sessionToken();
  if (!token) return { ok: false, reason: "unauthorized", status: 401 };
  return call(() => apiClient(token).GET("/api/v1/organizations/{id}/classes/{classId}/invites", { params: { path: { id, classId } }, signal: AbortSignal.timeout(5000) }));
}

export async function getClassRequests(id: string, classId: string): Promise<ApiResult<ClassRequestItem[]>> {
  const token = await sessionToken();
  if (!token) return { ok: false, reason: "unauthorized", status: 401 };
  return call(() => apiClient(token).GET("/api/v1/organizations/{id}/classes/{classId}/requests", { params: { path: { id, classId } }, signal: AbortSignal.timeout(5000) }));
}

/** Классы ученика и его заявки. */
export async function getMyClasses(): Promise<ApiResult<StudentClassItem[]>> {
  const token = await sessionToken();
  if (!token) return { ok: false, reason: "unauthorized", status: 401 };
  return call(() => apiClient(token).GET("/api/v1/classes/mine", { signal: AbortSignal.timeout(5000) }));
}

export type ScheduleSettings = components["schemas"]["ScheduleSettings"];
export type TeachingAssignment = components["schemas"]["AssignmentView"];
export type ScheduleLesson = components["schemas"]["LessonView"];

export async function getScheduleSettings(id: string): Promise<ApiResult<ScheduleSettings>> {
  const token = await sessionToken();
  if (!token) return { ok: false, reason: "unauthorized", status: 401 };
  return call(() => apiClient(token).GET("/api/v1/organizations/{id}/schedule/settings", { params: { path: { id } }, signal: AbortSignal.timeout(5000) }));
}

export async function getAssignments(id: string, filter: { classId?: string; teacherId?: string } = {}): Promise<ApiResult<TeachingAssignment[]>> {
  const token = await sessionToken();
  if (!token) return { ok: false, reason: "unauthorized", status: 401 };
  return call(() => apiClient(token).GET("/api/v1/organizations/{id}/schedule/assignments", { params: { path: { id }, query: filter }, signal: AbortSignal.timeout(5000) }));
}

export async function getLessons(id: string, filter: { classId?: string; teacherId?: string }): Promise<ApiResult<ScheduleLesson[]>> {
  const token = await sessionToken();
  if (!token) return { ok: false, reason: "unauthorized", status: 401 };
  return call(() => apiClient(token).GET("/api/v1/organizations/{id}/schedule/lessons", { params: { path: { id }, query: filter }, signal: AbortSignal.timeout(5000) }));
}

export type TeacherBlock = components["schemas"]["UnavailabilityView"];

export async function getUnavailability(id: string): Promise<ApiResult<TeacherBlock[]>> {
  const token = await sessionToken();
  if (!token) return { ok: false, reason: "unauthorized", status: 401 };
  return call(() => apiClient(token).GET("/api/v1/organizations/{id}/schedule/unavailability", { params: { path: { id } }, signal: AbortSignal.timeout(5000) }));
}

export type SchoolAnalytics = components["schemas"]["SchoolAnalytics"];

export async function getSchoolAnalytics(id: string): Promise<ApiResult<SchoolAnalytics>> {
  const token = await sessionToken();
  if (!token) return { ok: false, reason: "unauthorized", status: 401 };
  return call(() => apiClient(token).GET("/api/v1/organizations/{id}/analytics", { params: { path: { id } }, signal: AbortSignal.timeout(5000) }));
}

export type AssignmentSummary = components["schemas"]["AssignmentSummary"];
export type SubmissionRow = components["schemas"]["SubmissionRow"];
export type SubmissionView = components["schemas"]["SubmissionView"];
export type StudentAssignment = components["schemas"]["StudentAssignmentView"];
export type StudentAssignmentDetail = components["schemas"]["StudentAssignmentDetail"];

/** Задания школы (ADR-0089): учитель — свои, директор и завуч с «классами» — все. */
export async function getOrgAssignments(id: string, classId?: string): Promise<ApiResult<AssignmentSummary[]>> {
  const token = await sessionToken();
  if (!token) return { ok: false, reason: "unauthorized", status: 401 };
  return call(() => apiClient(token).GET("/api/v1/organizations/{id}/assignments", { params: { path: { id }, query: { classId } }, signal: AbortSignal.timeout(5000) }));
}

export async function getOrgAssignment(id: string, assignmentId: string): Promise<ApiResult<AssignmentSummary>> {
  const token = await sessionToken();
  if (!token) return { ok: false, reason: "unauthorized", status: 401 };
  return call(() => apiClient(token).GET("/api/v1/organizations/{id}/assignments/{assignmentId}", { params: { path: { id, assignmentId } }, signal: AbortSignal.timeout(5000) }));
}

export async function getSubmissions(id: string, assignmentId: string): Promise<ApiResult<SubmissionRow[]>> {
  const token = await sessionToken();
  if (!token) return { ok: false, reason: "unauthorized", status: 401 };
  return call(() => apiClient(token).GET("/api/v1/organizations/{id}/assignments/{assignmentId}/submissions", { params: { path: { id, assignmentId } }, signal: AbortSignal.timeout(5000) }));
}

export async function getSubmission(id: string, assignmentId: string, studentId: string): Promise<ApiResult<SubmissionView>> {
  const token = await sessionToken();
  if (!token) return { ok: false, reason: "unauthorized", status: 401 };
  return call(() =>
    apiClient(token).GET("/api/v1/organizations/{id}/assignments/{assignmentId}/submissions/{studentId}", { params: { path: { id, assignmentId, studentId } }, signal: AbortSignal.timeout(5000) }),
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
