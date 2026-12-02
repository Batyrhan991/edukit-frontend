"use client";

import { HubConnectionBuilder, HubConnectionState, LogLevel, type HubConnection } from "@microsoft/signalr";
import { useCallback, useEffect, useRef, useState } from "react";
import { clockOffset } from "./games";

/** Адрес канала игр (ADR-0070): на сервере nginx ведёт его прямо в API, в разработке — rewrite Next.js. */
export const GAME_HUB_PATH = "/hubs/games";

/** Без живого канала снимок запрашивается раз в столько миллисекунд (запасной путь при плохой сети). */
const FALLBACK_POLL_MS = 3000;

export type RoomFetch<T> = () => Promise<{ ok: true; data: T } | { ok: false; status: number; code?: string }>;

type Options<T> = {
  /** Получить снимок комнаты через API (права проверяет сервер). */
  fetchState: RoomFetch<T>;
  /** Подписаться на изменения: метод канала и его аргументы (WatchHost / WatchPlayer). */
  watch: { method: "WatchHost" | "WatchPlayer"; args: unknown[] };
  revisionOf: (state: T) => number;
  serverTimeOf: (state: T) => string;
  /** Начальный снимок, если уже получен (например, после создания комнаты). */
  initial?: T | null;
};

export type RoomStatus = "connecting" | "live" | "polling";

/**
 * Снимок комнаты, который обновляется сам: канал SignalR сообщает «ревизия N» → новый снимок через API. Если канал
 * недоступен или оборвался — запасной опрос раз в 3 секунды; после переподключения подписка повторяется.
 */
export function useGameRoom<T>({ fetchState, watch, revisionOf, serverTimeOf, initial = null }: Options<T>) {
  const [state, setState] = useState<T | null>(initial);
  const [error, setError] = useState<{ status: number; code?: string } | null>(null);
  const [status, setStatus] = useState<RoomStatus>("connecting");
  const [offset, setOffset] = useState(() => (initial ? clockOffset(serverTimeOf(initial), Date.now()) : 0));
  const revision = useRef(initial ? revisionOf(initial) : 0);
  const fetchRef = useRef(fetchState);
  const busy = useRef(false);
  const again = useRef(false);

  useEffect(() => {
    fetchRef.current = fetchState;
  }, [fetchState]);

  /** Обновить снимок; одновременно идёт не больше одного запроса, лишние сливаются в один повтор. */
  const refresh = useCallback(async () => {
    if (busy.current) {
      again.current = true;
      return;
    }
    busy.current = true;
    try {
      do {
        again.current = false;
        const result = await fetchRef.current();
        if (result.ok) {
          // Ответ на более ранний запрос не должен перезаписать более новый снимок.
          if (revisionOf(result.data) >= revision.current) {
            revision.current = revisionOf(result.data);
            setOffset(clockOffset(serverTimeOf(result.data), Date.now()));
            setState(result.data);
          }
          setError(null);
        } else {
          setError({ status: result.status, code: result.code });
        }
      } while (again.current);
    } finally {
      busy.current = false;
    }
  }, [revisionOf, serverTimeOf]);

  /** Применить снимок, полученный в ответ на действие (команда, ответ), без лишнего запроса. */
  const apply = useCallback(
    (next: T) => {
      if (revisionOf(next) >= revision.current) {
        revision.current = revisionOf(next);
        setOffset(clockOffset(serverTimeOf(next), Date.now()));
        setState(next);
      }
    },
    [revisionOf, serverTimeOf],
  );

  const watchKey = JSON.stringify(watch);
  useEffect(() => {
    let stopped = false;
    let connection: HubConnection | null = null;
    const { method, args } = JSON.parse(watchKey) as Options<T>["watch"];

    const subscribe = async () => {
      if (!connection || connection.state !== HubConnectionState.Connected) return;
      const ok = await connection.invoke<boolean>(method, ...args).catch(() => false);
      if (!stopped) setStatus(ok ? "live" : "polling");
      void refresh();
    };

    connection = new HubConnectionBuilder()
      .withUrl(GAME_HUB_PATH, { withCredentials: true })
      .withAutomaticReconnect([0, 1000, 2000, 5000, 10000, 10000, 30000])
      .configureLogging(LogLevel.None)
      .build();
    connection.on("changed", (next: number) => {
      if (typeof next !== "number" || next > revision.current) void refresh();
    });
    connection.onreconnecting(() => !stopped && setStatus("polling"));
    connection.onreconnected(() => void subscribe());
    connection.onclose(() => !stopped && setStatus("polling"));

    void refresh();
    connection
      .start()
      .then(subscribe)
      .catch(() => !stopped && setStatus("polling"));

    return () => {
      stopped = true;
      void connection?.stop();
    };
  }, [watchKey, refresh]);

  // Запасной опрос, пока живого канала нет; при скрытой вкладке не опрашиваем.
  useEffect(() => {
    if (status === "live") return;
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, FALLBACK_POLL_MS);
    return () => clearInterval(timer);
  }, [status, refresh]);

  return { state, error, status, offset, refresh, apply };
}

/** Текущее время, обновляемое раз в 250 мс — для таймера вопроса. */
export function useNow(active: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, [active]);
  return now;
}
