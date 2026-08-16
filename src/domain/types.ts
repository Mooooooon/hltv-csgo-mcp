export type EntityType = "team" | "player" | "event";
export type CoverageStatus = "complete" | "partial" | "unavailable";
export type CacheStatus = "fresh" | "miss" | "stale";
export type MatchStatus = "upcoming" | "live" | "finished" | "unknown";
export type MatchKind = "upcoming" | "live" | "results" | "all";

export type ErrorCode =
  | "not_found"
  | "ambiguous"
  | "invalid_input"
  | "rate_limited"
  | "upstream_unavailable"
  | "parse_failed";

export interface SourceInfo {
  provider: "HLTV";
  backend: "html";
  page_url: string;
  fetched_at: string;
  cache_status: CacheStatus;
  is_stale: boolean;
  stale_age_seconds: number | null;
  attribution: "Data from HLTV.org";
  license: string;
}

export interface ToolErrorData {
  code: ErrorCode;
  message: string;
  retry_after_seconds: number | null;
  candidates: SearchCandidate[];
}

export interface DataEnvelope<T> {
  ok: boolean;
  data: T | null;
  coverage: Record<string, CoverageStatus>;
  warnings: string[];
  source: SourceInfo | null;
  error: ToolErrorData | null;
}

export interface SearchCandidate {
  entity_type: EntityType;
  id: number;
  name: string;
  url: string;
  description: string | null;
}

export interface SearchResult {
  query: string;
  candidates: SearchCandidate[];
}

export interface SearchOptions {
  query: string;
  types?: EntityType[] | undefined;
  limit?: number | undefined;
}

export interface MatchTeam {
  id: number | null;
  name: string;
  score: number | null;
  winner: boolean | null;
}

export interface HltvMatch {
  match_id: number;
  url: string;
  event_id: number | null;
  event_name: string | null;
  event_type: string | null;
  start_time: string | null;
  status: MatchStatus;
  best_of: string | null;
  stars: number | null;
  teams: MatchTeam[];
}

export interface MatchList {
  kind: MatchKind;
  matches: HltvMatch[];
}

export interface MatchListOptions {
  kind: MatchKind;
  team?: string | undefined;
  event_id?: number | undefined;
  from?: string | undefined;
  to?: string | undefined;
  limit?: number | undefined;
}

export interface HltvMatchMap {
  map_name: string | null;
  team1: string | null;
  team1_score: number | null;
  team1_won: boolean | null;
  team2: string | null;
  team2_score: number | null;
  team2_won: boolean | null;
}

export interface HltvStream {
  name: string | null;
  url: string | null;
  viewers: number | null;
}

export interface HltvMatchDetails {
  match_id: number;
  url: string;
  event_id: number | null;
  event_name: string | null;
  event_type: string | null;
  start_time: string | null;
  status: MatchStatus;
  format: string | null;
  teams: MatchTeam[];
  maps: HltvMatchMap[];
  streams: HltvStream[];
}

export interface HltvDataSource {
  searchEntities(options: SearchOptions): Promise<DataEnvelope<SearchResult>>;
  listMatches(options: MatchListOptions): Promise<DataEnvelope<MatchList>>;
  getMatch(url: string): Promise<DataEnvelope<HltvMatchDetails>>;
  close(): void;
}
