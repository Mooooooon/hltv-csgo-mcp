import type { ErrorCode, SearchCandidate } from "./types.js";

export class HltvError extends Error {
  readonly code: ErrorCode;
  readonly retryAfterSeconds: number | null;
  readonly candidates: SearchCandidate[];

  constructor(
    code: ErrorCode,
    message: string,
    options: { retryAfterSeconds?: number; candidates?: SearchCandidate[]; cause?: unknown } = {}
  ) {
    super(message, { cause: options.cause });
    this.name = "HltvError";
    this.code = code;
    this.retryAfterSeconds = options.retryAfterSeconds ?? null;
    this.candidates = options.candidates ?? [];
  }
}

export function toHltvError(error: unknown): HltvError {
  if (error instanceof HltvError) {
    return error;
  }

  return new HltvError("upstream_unavailable", "HLTV.org request failed.", {
    cause: error
  });
}
