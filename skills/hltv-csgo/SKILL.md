---
name: hltv-csgo
description: Query Counter-Strike schedules, results, teams, players, events, match maps, and stream links from HLTV.org through the hltv-csgo MCP tools. Use for CS2/CS:GO esports schedule and results questions. Do not use for non-HLTV statistics, betting advice, or general Counter-Strike gameplay questions.
---

# HLTV Counter-Strike

Use the read-only MCP tools to answer Counter-Strike esports questions with source URLs and fetch times. Treat missing or unparsed fields as unknown.

## Workflow

1. Identify whether the request concerns a schedule, live match, result, team, player, event, match map, or stream.
2. Call `search_hltv_entities` when the exact HLTV display name or event id is uncertain.
3. If search returns multiple plausible candidates, present them and ask the user to choose. Never select solely from search rank.
4. Call `list_hltv_matches` for schedules and results. Use `kind: "upcoming"`, `"live"`, `"results"`, or `"all"`; pass an exact `team` display name or `event_id` only when confirmed.
5. Call `get_hltv_match` only when the user asks about one match's maps, map scores, or streams. Pass the exact `url` returned by `list_hltv_matches`.
6. Inspect `ok`, `coverage`, `warnings`, and `source` before composing the answer. Read [references/schema.md](references/schema.md) when exact result semantics or error recovery is needed.

## Answering rules

- Answer in the user's language while preserving official team, player, and event names.
- Use only returned fields for HLTV-backed claims. Do not fill `null`, `partial`, or `unavailable` fields from memory.
- Convert UTC times to the user's requested timezone only when the timezone is known; retain UTC otherwise.
- Distinguish an empty match list from unavailable parsing. Explain relevant warnings briefly.
- End with the HLTV page link and the `source.fetched_at` time. Mention stale cache when `source.is_stale` is true.
- Attribute the data to HLTV.org. Do not imply that HLTV.org endorses the answer.

## Failure handling

- If an MCP tool is unavailable, tell the user that the local `hltv-csgo-mcp` server must be configured; do not substitute undocumented HTML scraping.
- For `ambiguous`, show `error.candidates` and request confirmation.
- For `rate_limited`, report `retry_after_seconds` and avoid immediate retry loops.
- For `not_found`, verify the match URL is a full HLTV match URL from `list_hltv_matches`.
- For `parse_failed` or `coverage: unavailable`, state that the current HLTV page structure is unsupported and link the source when provided.
- For `upstream_unavailable`, use stale data only when the tool explicitly returned it as a successful envelope.
