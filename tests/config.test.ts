import { describe, expect, it } from "vitest";
import { loadConfig } from "../src/config.js";

describe("configuration", () => {
  it("uses a Cloudflare-compatible browser user agent by default", () => {
    const config = loadConfig({
      HLTV_CACHE_PATH: ":memory:",
      HLTV_REQUEST_INTERVAL_MS: "1"
    });
    expect(config.userAgent).toContain("Chrome/124 Safari/537.36");
    expect(config.requestIntervalMs).toBe(2_100);
  });

  it("allows the user agent to be overridden", () => {
    const config = loadConfig({
      HLTV_USER_AGENT: "MyAssistant/1.0 (dev@example.com)",
      HLTV_CACHE_PATH: ":memory:"
    });
    expect(config.userAgent).toBe("MyAssistant/1.0 (dev@example.com)");
  });
});
