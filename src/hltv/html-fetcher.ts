import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type { AppConfig } from "../config.js";
import { HltvError } from "../domain/errors.js";

const execFileAsync = promisify(execFile);

export interface HtmlResponse {
  status: number;
  html: string;
  finalUrl: string;
}

export type HtmlFetcher = (url: string) => Promise<HtmlResponse>;

export class CurlHtmlFetcher {
  constructor(private readonly config: Pick<AppConfig, "userAgent" | "requestTimeoutMs">) {}

  async fetch(url: string): Promise<HtmlResponse> {
    const curlCommand = process.platform === "win32" ? "curl.exe" : "curl";
    const timeoutSeconds = Math.max(5, Math.ceil(this.config.requestTimeoutMs / 1_000));
    const args = [
      "-sS",
      "-L",
      "--max-time",
      String(timeoutSeconds),
      "-A",
      this.config.userAgent,
      "-w",
      "\n__HLTV_HTTP_STATUS__:%{http_code}\n__HLTV_FINAL_URL__:%{url_effective}",
      url
    ];

    let stdout: string;
    try {
      const result = await execFileAsync(curlCommand, args, {
        encoding: "utf8",
        maxBuffer: 30 * 1024 * 1024,
        timeout: this.config.requestTimeoutMs + 10_000,
        windowsHide: true
      });
      stdout = result.stdout;
    } catch (error) {
      const details = error instanceof Error ? error.message : String(error);
      throw new HltvError("upstream_unavailable", `curl failed for ${url}: ${details}`, {
        cause: error
      });
    }

    const statusMarker = "__HLTV_HTTP_STATUS__:";
    const urlMarker = "__HLTV_FINAL_URL__:";
    const statusIndex = stdout.lastIndexOf(statusMarker);
    const urlIndex = stdout.lastIndexOf(urlMarker);
    if (statusIndex < 0) {
      throw new HltvError("upstream_unavailable", `curl returned an unexpected response for ${url}.`);
    }

    const bodyEnd = Math.min(
      statusIndex,
      urlIndex >= 0 ? urlIndex : Number.POSITIVE_INFINITY
    );
    const html = stdout.slice(0, bodyEnd).replace(/\n$/, "");
    const statusText = stdout.slice(statusIndex + statusMarker.length).split(/\s+/, 1)[0] ?? "0";
    const finalUrl =
      urlIndex >= 0
        ? stdout.slice(urlIndex + urlMarker.length).split(/\s+/, 1)[0] ?? url
        : url;
    const status = Number.parseInt(statusText, 10);

    if (status === 404) {
      throw new HltvError("not_found", `HLTV.org returned 404 for ${url}.`);
    }
    if (status === 429) {
      throw new HltvError("rate_limited", `HLTV.org rate-limited the request for ${url}.`, {
        retryAfterSeconds: 30
      });
    }
    if (!Number.isFinite(status) || status < 200 || status >= 300) {
      throw new HltvError("upstream_unavailable", `HLTV.org returned HTTP ${status} for ${url}.`);
    }

    return { status, html, finalUrl };
  }
}
