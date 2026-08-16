import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { parseMatchDetails } from "../src/parsers/match-details-parser.js";
import { filterMatches, parseResults, parseUpcomingMatches } from "../src/parsers/matches-parser.js";
import { parseSearchResults } from "../src/parsers/search-parser.js";

const fixtureDirectory = fileURLToPath(new URL("./fixtures/", import.meta.url));

function fixture(name: string): string {
  return fs.readFileSync(`${fixtureDirectory}/${name}`, "utf8");
}

describe("search parser", () => {
  it("parses players, teams, and events from HLTV search results", () => {
    const results = parseSearchResults(fixture("search.html"));
    expect(results).toHaveLength(3);
    expect(results[0]).toMatchObject({
      entity_type: "player",
      id: 14437,
      name: "Edivan 'navid3ra' Lima Souza",
      url: "https://www.hltv.org/player/14437/navid3ra"
    });
    expect(results[1]?.entity_type).toBe("team");
    expect(results[2]?.entity_type).toBe("event");
  });
});

describe("match list parsers", () => {
  it("parses upcoming and live matches with event metadata", () => {
    const matches = parseUpcomingMatches(fixture("matches.html"), Date.parse("2026-08-16T00:00:00Z"));
    expect(matches).toHaveLength(2);
    expect(matches[0]).toMatchObject({
      match_id: 1,
      event_id: 123,
      event_name: "Test Event",
      event_type: "Lan",
      status: "upcoming",
      best_of: "bo3",
      teams: [
        { id: 10, name: "Team A", score: null, winner: null },
        { id: 20, name: "Team B", score: null, winner: null }
      ]
    });
    expect(matches[1]).toMatchObject({
      match_id: 2,
      event_id: 456,
      event_name: "Ranked Event",
      status: "live"
    });
  });

  it("parses results with timestamps and scores", () => {
    const matches = parseResults(fixture("results.html"));
    expect(matches).toHaveLength(1);
    expect(matches[0]).toMatchObject({
      match_id: 100,
      event_name: "Test Event",
      status: "finished",
      best_of: "bo3",
      teams: [
        { name: "Team A", score: 2, winner: true },
        { name: "Team B", score: 1, winner: false }
      ]
    });
    expect(matches[0]?.start_time).toBe(new Date(1786898915000).toISOString());
  });

  it("filters by team, event, and date", () => {
    const matches = parseUpcomingMatches(fixture("matches.html"), Date.parse("2026-08-16T00:00:00Z"));
    expect(filterMatches(matches, { team: "team b" })).toHaveLength(1);
    expect(filterMatches(matches, { event_id: 456 })).toHaveLength(1);
    expect(filterMatches(matches, { from: "2026-08-16T18:00:00Z" })).toHaveLength(1);
  });
});

describe("match details parser", () => {
  it("parses teams, scores, maps, and streams while skipping unplayed maps", () => {
    const match = parseMatchDetails(
      fixture("match.html"),
      "https://www.hltv.org/matches/100/team-a-vs-team-b",
      Date.parse("2026-08-16T00:00:00Z")
    );
    expect(match).not.toBeNull();
    expect(match).toMatchObject({
      match_id: 100,
      event_id: 123,
      event_name: "Test Event",
      event_type: "LAN",
      status: "finished",
      format: "Best of 3 (LAN)",
      teams: [
        { id: 10, name: "Team A", score: 2, winner: true },
        { id: 20, name: "Team B", score: 1, winner: false }
      ]
    });
    expect(match?.maps).toHaveLength(1);
    expect(match?.maps[0]).toMatchObject({
      map_name: "Dust2",
      team1_score: 13,
      team2_score: 8
    });
    expect(match?.streams).toHaveLength(1);
  });
});

