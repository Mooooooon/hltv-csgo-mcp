import os from "node:os";
import path from "node:path";

export interface AppConfig {
  userAgent: string;
  cachePath: string;
  requestIntervalMs: number;
  requestTimeoutMs: number;
  cookie: string | null;
  proxy: string | null;
  curlBinary: string | null;
}

export function defaultUserAgent(platform: NodeJS.Platform = process.platform): string {
  if (platform === "linux") {
    return "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/124 Safari/537.36";
  }
  if (platform === "darwin") {
    return "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/124 Safari/537.36";
  }
  return "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124 Safari/537.36";
}

export function defaultCurlBinary(platform: NodeJS.Platform = process.platform): string {
  return platform === "win32" ? "curl.exe" : "curl";
}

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
    userAgent: env.HLTV_USER_AGENT?.trim() || defaultUserAgent(),
    cachePath: cacheRoot,
    requestIntervalMs,
    requestTimeoutMs,
    cookie: env.HLTV_COOKIE?.trim() || null,
    proxy: env.HLTV_PROXY?.trim() || null,
    curlBinary: env.HLTV_CURL_BINARY?.trim() || null
  };
}
