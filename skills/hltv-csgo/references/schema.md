# hltv-csgo MCP schema

## Tools

### search_hltv_entities

- Input: `query`, optional `types` (`team`, `player`, `event`), optional `limit`.
- Output: `SearchResult` containing ranked `candidates`.
- Candidate fields: `entity_type`, `id`, `name`, `url`, `description`.
- Use `team` as an exact display-name filter for `list_hltv_matches`. Event candidates provide `event_id`.

### list_hltv_matches

- Input: `kind` (`upcoming`, `live`, `results`, `all`), optional `team`, `event_id`, `from`, `to`, `limit`.
- Output: `MatchList` containing `matches`.
- Match fields: `match_id`, `url`, `event_id`, `event_name`, `event_type`, `start_time`, `status`, `best_of`, `stars`, `teams`.
- Team fields: `id`, `name`, `score`, `winner`.
- Results pages expose `event_id` as `null`; filter results by exact team name or by match URL when event filtering is needed.

### get_hltv_match

- Input: `url`, an exact HLTV match URL.
- Output: `HltvMatchDetails`.
- Detail fields: `teams`, `format`, `event_name`, `event_id`, `event_type`, `start_time`, `status`, `maps`, `streams`.
- Map fields: `map_name`, team names, team scores, and per-team `won` flags.
- Stream fields: `name`, `url`, `viewers`.

## Envelope

All tools return:

- `ok`: whether the request completed as a normal envelope.
- `data`: typed result, or `null` on failure.
- `coverage`: section-level `complete`, `partial`, or `unavailable`.
- `warnings`: human-readable caveats, including stale-cache notices.
- `source`: provider, backend, page URL, cache status, stale flag, and fetched time.
- `error`: typed error with `code`, `message`, `retry_after_seconds`, and `candidates`.

`partial` means the parser succeeded for some requested records but truncated or omitted others. `unavailable` means the current parser did not establish that section; it does not prove the source has no data.
