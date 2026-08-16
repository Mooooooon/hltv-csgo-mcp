import type { AppConfig } from "../config.js";
import { HltvError, toHltvError } from "../domain/errors.js";
import type {
  CacheStatus,
  DataEnvelope,
  HltvDataSource,
  HltvMatch,
  HltvMatchDetails,
  MatchList,
  MatchListOptions,
  SearchCandidate,
  SearchOptions,
  SearchResult,
  SourceInfo
} from "../domain/types.js";
import type { CacheStore } from "../infrastructure/cache.js";
import { SqliteCache } from "../infrastructure/cache.js";
import { SerialRateLimiter } from "../infrastructure/rate-limiter.js";
import { parseMatchDetails } from "../parsers/match-details-parser.js";
import {
  deduplicateMatches,
  filterMatches,
  parseResults,
  parseUpcomingMatches
} from "../parsers/matches-parser.js";
import { parseSearchResults } from "../parsers/search-parser.js";
import { HLTV_BASE_URL, normalizeMatchUrl } from "../parsers/html-utils.js";
import { CurlHtmlFetcher, type HtmlFetcher, type HtmlResponse } from "./html-fetcher.js";

const MINUTE = 60 * 1_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const TTL = {
  search: DAY,
  upcoming: 5 * MINUTE,
  results: 15 * MINUTE,
  match: 15 * MINUTE
} as const;

interface RequestMetadata {
  fetchedAt: number;
  cacheStatus: CacheStatus;
  isStale: boolean;
  staleAgeSeconds: number | null;
}

interface CachedHtml {
  value: HtmlResponse;
  meta: RequestMetadata;
}


function parseHtml<T>(operation: () => T, url: string): T {
  try {
    return operation();
  } catch (error) {
    throw new HltvError("parse_failed", `Failed to parse HLTV response from ${url}.`, {
      cause: error
    });
  }
}
export interface DataSourceOptions {
  cache?: CacheStore;
  fetcher?: HtmlFetcher;
  now?: () => number;
}

function sourceFor(url: string, meta: RequestMetadata): SourceInfo {
  return {
    provider: "HLTV",
    backend: "html",
    page_url: url,
    fetched_at: new Date(meta.fetchedAt).toISOString(),
    cache_status: meta.cacheStatus,
    is_stale: meta.isStale,
    stale_age_seconds: meta.staleAgeSeconds,
    attribution: "Data from HLTV.org",
    license: "Subject to HLTV.org terms"
  };
}

function staleWarning(meta: RequestMetadata): string[] {
  return meta.isStale
    ? [`HLTV.org was unavailable; serving stale cache (${meta.staleAgeSeconds ?? 0}s beyond TTL).`]
    : [];
}

export class HltvHtmlDataSource implements HltvDataSource {
  private readonly cache: CacheStore;
  private readonly fetcher: HtmlFetcher;
  private readonly rateLimiter: SerialRateLimiter;
  private readonly now: () => number;

  constructor(config: AppConfig, options: DataSourceOptions = {}) {
    this.cache = options.cache ?? new SqliteCache(config.cachePath);
    const curlFetcher = new CurlHtmlFetcher(config);
    this.fetcher = options.fetcher ?? (url => curlFetcher.fetch(url));
    this.rateLimiter = new SerialRateLimiter(config.requestIntervalMs, options.now ?? Date.now);
    this.now = options.now ?? Date.now;
  }

  async searchEntities(options: SearchOptions): Promise<DataEnvelope<SearchResult>> {
    try {
      const query = options.query.trim();
      const limit = Math.min(10, Math.max(1, options.limit ?? 5));
      const url = `${HLTV_BASE_URL}/search?query=${encodeURIComponent(query)}`;
      const html = await this.requestHtml(url, TTL.search);
      const parsed = parseHtml(() => parseSearchResults(html.value.html), url);
      let candidates = parsed;
      if (options.types?.length) {
        const allowed = new Set(options.types);
        candidates = candidates.filter(candidate => allowed.has(candidate.entity_type));
      }
      const truncated = candidates.length > limit;
      candidates = candidates.slice(0, limit);

      return this.success(
        { query, candidates },
        { candidates: candidates.length === 0 ? "complete" : truncated ? "partial" : "complete" },
        staleWarning(html.meta),
        sourceFor(url, html.meta)
      );
    } catch (error) {
      return this.failure(error);
    }
  }

  async listMatches(options: MatchListOptions): Promise<DataEnvelope<MatchList>> {
    try {
      const limit = Math.min(50, Math.max(1, options.limit ?? 10));
      const matches: HltvMatch[] = [];
      const warnings: string[] = [];
      let sourceUrl = `${HLTV_BASE_URL}/matches`;
      let meta: RequestMetadata | null = null;

      if (options.kind === "results") {
        sourceUrl = `${HLTV_BASE_URL}/results`;
        const html = await this.requestHtml(sourceUrl, TTL.results);
        meta = html.meta;
        matches.push(...parseHtml(() => parseResults(html.value.html, this.now()), sourceUrl));
        warnings.push(...staleWarning(html.meta));
      } else {
        const html = await this.requestHtml(sourceUrl, TTL.upcoming);
        meta = html.meta;
        const upcoming = parseHtml(() => parseUpcomingMatches(html.value.html, this.now()), sourceUrl);
        matches.push(...upcoming);
        warnings.push(...staleWarning(html.meta));

        if (options.kind === "all") {
          const resultsUrl = `${HLTV_BASE_URL}/results`;
          const resultsHtml = await this.requestHtml(resultsUrl, TTL.results);
          matches.push(...parseHtml(() => parseResults(resultsHtml.value.html, this.now()), resultsUrl));
          warnings.push(...staleWarning(resultsHtml.meta));
        }
      }

      const filterOptions: { team?: string; event_id?: number; from?: string; to?: string } = {};
      if (options.team !== undefined) filterOptions.team = options.team;
      if (options.event_id !== undefined) filterOptions.event_id = options.event_id;
      if (options.from !== undefined) filterOptions.from = options.from;
      if (options.to !== undefined) filterOptions.to = options.to;
      let filtered = filterMatches(matches, filterOptions);

      if (options.kind === "upcoming") {
        filtered = filtered.filter(match => match.status === "upcoming");
      } else if (options.kind === "live") {
        filtered = filtered.filter(match => match.status === "live");
      } else if (options.kind === "results") {
        filtered = filtered.filter(match => match.status === "finished");
      }

      const truncated = filtered.length > limit;
      filtered = deduplicateMatches(filtered).slice(0, limit);

      return this.success(
        { kind: options.kind, matches: filtered },
        { matches: truncated ? "partial" : "complete" },
        warnings,
        sourceFor(sourceUrl, meta ?? {
          fetchedAt: this.now(),
          cacheStatus: "miss",
          isStale: false,
          staleAgeSeconds: null
        })
      );
    } catch (error) {
      return this.failure(error);
    }
  }

  async getMatch(url: string): Promise<DataEnvelope<HltvMatchDetails>> {
    try {
      const normalized = normalizeMatchUrl(url);
      if (!normalized) {
        throw new HltvError(
          "invalid_input",
          "url must be an HLTV match URL like https://www.hltv.org/matches/2396595/team-a-vs-team-b."
        );
      }

      const html = await this.requestHtml(normalized, TTL.match);
      const match = parseHtml(() => parseMatchDetails(html.value.html, normalized, this.now()), normalized);
      if (!match) {
        throw new HltvError("parse_failed", "The HLTV match page could not be parsed.", {
          candidates: []
        });
      }

      return this.success(
        match,
        {
          teams: "complete",
          maps: match.maps.length > 0 ? "complete" : "unavailable",
          streams: match.streams.length > 0 ? "complete" : "unavailable"
        },
        staleWarning(html.meta),
        sourceFor(normalized, html.meta)
      );
    } catch (error) {
      return this.failure(error);
    }
  }

  close(): void {
    this.cache.close();
  }

  private async requestHtml(url: string, ttlMs: number): Promise<CachedHtml> {
    const now = this.now();
    const cached = this.cache.get<HtmlResponse>(url, now);
    if (cached && !cached.isStale) {
      return {
        value: cached.value,
        meta: {
          fetchedAt: cached.fetchedAt,
          cacheStatus: "fresh",
          isStale: false,
          staleAgeSeconds: null
        }
      };
    }

    try {
      const response = await this.rateLimiter.schedule(() => this.fetcher(url));
      this.cache.set(url, response, ttlMs, now);
      return {
        value: response,
        meta: {
          fetchedAt: now,
          cacheStatus: cached ? "miss" : "miss",
          isStale: false,
          staleAgeSeconds: null
        }
      };
    } catch (error) {
      if (cached) {
        return {
          value: cached.value,
          meta: {
            fetchedAt: cached.fetchedAt,
            cacheStatus: "stale",
            isStale: true,
            staleAgeSeconds: Math.max(0, now - cached.expiresAt)
          }
        };
      }
      throw error;
    }
  }

  private success<T>(
    data: T,
    coverage: Record<string, "complete" | "partial" | "unavailable">,
    warnings: string[],
    source: SourceInfo
  ): DataEnvelope<T> {
    return { ok: true, data, coverage, warnings, source, error: null };
  }

  private failure<T>(error: unknown): DataEnvelope<T> {
    const normalized = toHltvError(error);
    const candidates: SearchCandidate[] =
      normalized instanceof HltvError ? normalized.candidates : [];
    return {
      ok: false,
      data: null,
      coverage: {},
      warnings: [],
      source: null,
      error: {
        code: normalized.code,
        message: normalized.message,
        retry_after_seconds: normalized.retryAfterSeconds,
        candidates
      }
    };
  }
}


