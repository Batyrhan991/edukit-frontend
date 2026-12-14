import type { NextRequest } from "next/server";

/**
 * Same-origin прокси к EduKit API (ADR-0016): браузер обращается только к адресу сайта, поэтому
 * cookie сессии остаётся first-party, а API не открывает CORS. Прокси не проверяет права — это делает API.
 */

const API_URL = process.env.EDUKIT_API_URL ?? "http://localhost:5080";
const MAX_BODY_BYTES = 1_000_000;
const TIMEOUT_MS = 15_000;
// Загрузки файлов — только эти адреса, дольше обычного (проверка антивирусом): файлы AI-чата до 50 МБ (ADR-0046),
// файлы работ ученика до 10 МБ (ADR-0089).
const UPLOADS: { path: RegExp; maxBytes: number }[] = [
  { path: /^chat\/conversations\/[0-9a-f-]{36}\/attachments$/i, maxBytes: 50 * 1024 * 1024 + 64 * 1024 },
  { path: /^student\/assignments\/[0-9a-f-]{36}\/files$/i, maxBytes: 10 * 1024 * 1024 + 64 * 1024 },
];
const UPLOAD_TIMEOUT_MS = 120_000;

const forwardedRequestHeaders = ["accept", "accept-language", "content-type", "cookie", "idempotency-key", "user-agent", "x-correlation-id", "x-edukit-csrf", "x-game-token"];
// location — перенаправления входа через Google (на accounts.google.com и обратно на страницы сайта).
const forwardedResponseHeaders = ["content-type", "content-disposition", "x-correlation-id", "retry-after", "location"];

function problem(status: number, code: string, title: string) {
  return Response.json({ status, title, code }, { status, headers: { "content-type": "application/problem+json" } });
}

async function forward(request: NextRequest, ctx: RouteContext<"/api/v1/[...path]">) {
  const { path } = await ctx.params;
  if (path.some((segment) => segment === ".." || segment === "." || segment.length === 0)) {
    return problem(400, "proxy.invalid_path", "Invalid path.");
  }

  const target = new URL(`/api/v1/${path.map(encodeURIComponent).join("/")}${request.nextUrl.search}`, API_URL);

  const headers = new Headers();
  for (const name of forwardedRequestHeaders) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }
  // Адрес клиента для лимита частоты в API (ADR-0025). Заголовку от клиента верить нельзя — его можно подделать,
  // поэтому передаём его только когда сайт стоит за своим балансировщиком, который этот заголовок перезаписывает.
  if (process.env.EDUKIT_TRUST_UPSTREAM_PROXY === "true") {
    const clientIp = request.headers.get("x-forwarded-for")?.split(",").at(-1)?.trim();
    if (clientIp) headers.set("x-forwarded-for", clientIp);
  }

  const upload = request.method === "POST" ? UPLOADS.find((u) => u.path.test(path.join("/"))) : undefined;
  const maxBody = upload?.maxBytes ?? MAX_BODY_BYTES;
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (declared > maxBody) {
    return problem(413, "proxy.body_too_large", "Request body is too large.");
  }

  let body: ArrayBuffer | undefined;
  if (request.method !== "GET" && request.method !== "HEAD") {
    body = await request.arrayBuffer();
    if (body.byteLength > maxBody) {
      return problem(413, "proxy.body_too_large", "Request body is too large.");
    }
  }

  let upstream: Response;
  try {
    upstream = await fetch(target, {
      method: request.method,
      headers,
      body,
      redirect: "manual",
      cache: "no-store",
      signal: AbortSignal.timeout(upload ? UPLOAD_TIMEOUT_MS : TIMEOUT_MS),
    });
  } catch {
    return problem(502, "api.unreachable", "EduKit API is unreachable.");
  }

  const responseHeaders = new Headers();
  for (const name of forwardedResponseHeaders) {
    const value = upstream.headers.get(name);
    if (value) responseHeaders.set(name, value);
  }
  for (const cookie of upstream.headers.getSetCookie()) {
    responseHeaders.append("set-cookie", cookie);
  }
  responseHeaders.set("cache-control", "no-store");

  const hasBody = upstream.status !== 204 && upstream.status !== 304;
  return new Response(hasBody ? upstream.body : null, { status: upstream.status, headers: responseHeaders });
}

export const GET = forward;
export const POST = forward;
export const PUT = forward;
export const PATCH = forward;
export const DELETE = forward;
