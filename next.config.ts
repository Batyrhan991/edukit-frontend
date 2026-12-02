import path from "node:path";
import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  // Корень проекта задан явно: иначе Next.js может принять за корень папку пользователя.
  outputFileTracingRoot: path.join(__dirname),
  turbopack: {
    root: path.join(__dirname),
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  // Канал игровых комнат (ADR-0070). На сервере его до сайта перехватывает nginx и ведёт прямо в API (WebSocket);
  // здесь — запасной путь для разработки: SignalR сам перейдёт на SSE или long polling, если WebSocket не пройдёт.
  async rewrites() {
    const api = process.env.EDUKIT_API_URL ?? "http://localhost:5080";
    return [{ source: "/hubs/:path*", destination: `${api}/hubs/:path*` }];
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
