import os from "node:os";
import path from "node:path";

export interface AppConfig {
  userAgent: string;
  cachePath: string;
  requestIntervalMs: number;
  requestTimeoutMs: number;
  cookie: string | null;
  proxy: string | null;
}

const DEFAULT_USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124 Safari/537.36";

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const cacheRoot =
    env.HLTV_CACHE_PATH ??
    path.join(
      env.LOCALAPPDATA ?? path.join(os.homedir(), ".cache"),
      "hltv-csgo-mcp",
      "cache.sqlite"
    );

  const requestIntervalMs = Math.max(2_100, Number(env.HLTV_REQUEST_INTERVAL_MS) || 2_100);
  const requestTimeoutMs = Math.min(120_000, Math.max(5_000, Number(env.HLTV_REQUEST_TIMEOUT_MS) || 30_000));

  return {
    userAgent: env.HLTV_USER_AGENT?.trim() || DEFAULT_USER_AGENT,
    cachePath: cacheRoot,
    requestIntervalMs,
    requestTimeoutMs,
    cookie: env.HLTV_COOKIE?.trim() || null,
    proxy: env.HLTV_PROXY?.trim() || null
  };
}
