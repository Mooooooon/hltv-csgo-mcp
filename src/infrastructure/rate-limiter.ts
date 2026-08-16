export type Sleep = (milliseconds: number) => Promise<void>;
export type Now = () => number;

export const defaultSleep: Sleep = milliseconds =>
  new Promise(resolve => setTimeout(resolve, milliseconds));

export class SerialRateLimiter {
  private tail: Promise<void> = Promise.resolve();
  private lastStart = Number.NEGATIVE_INFINITY;

  constructor(
    readonly intervalMs: number,
    private readonly now: Now = Date.now,
    private readonly sleep: Sleep = defaultSleep
  ) {}

  schedule<T>(operation: () => Promise<T>): Promise<T> {
    const run = this.tail.then(async () => {
      const waitMs = Math.max(0, this.lastStart + this.intervalMs - this.now());
      if (waitMs > 0) {
        await this.sleep(waitMs);
      }
      this.lastStart = this.now();
      return operation();
    });

    this.tail = run.then(
      () => undefined,
      () => undefined
    );
    return run;
  }
}
