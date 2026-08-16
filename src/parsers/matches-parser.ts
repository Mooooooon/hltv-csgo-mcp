import { load, type Cheerio } from "cheerio";
import type { AnyNode } from "domhandler";
import type { HltvMatch, MatchTeam } from "../domain/types.js";
import {
  absoluteUrl,
  attrInteger,
  cleanText,
  extractMatchId,
  parseInteger,
  unixToIso
} from "./html-utils.js";

function teamScore(
  teamCells: Cheerio<AnyNode>,
  scoreWon: number | null,
  scoreLost: number | null
): MatchTeam[] {
  const teams: MatchTeam[] = [];
  teamCells.each((_index, cell) => {
    const $cell = teamCells.eq(_index);
    const nameElement = $cell.find(".team").first();
    const name = cleanText(nameElement);
    if (!name) {
      return;
    }
    teams.push({
      id: null,
      name,
      score: null,
      winner: nameElement.hasClass("team-won")
    });
  });

  if (teams.length !== 2) {
    return teams;
  }

  const firstScore = teams[0]?.winner ? scoreWon : scoreLost;
  const secondScore = teams[1]?.winner ? scoreWon : scoreLost;
  teams[0]!.score = firstScore;
  teams[1]!.score = secondScore;
  return teams;
}

export function parseUpcomingMatches(html: string, now = Date.now()): HltvMatch[] {
  const $ = load(html);
  const matches: HltvMatch[] = [];

  $(".match-wrapper[data-match-id]").each((_index, element) => {
    const wrapper = $(element);
    const matchId = attrInteger(wrapper, "data-match-id");
    if (matchId === null) {
      return;
    }

    const link = wrapper.find("a[href*='/matches/']").first();
    const url = absoluteUrl(link.attr("href"));
    if (!url) {
      return;
    }

    const team1 = cleanText(wrapper.find(".match-team.team1 .match-teamname").first());
    const team2 = cleanText(wrapper.find(".match-team.team2 .match-teamname").first());
    if (!team1 || !team2) {
      return;
    }

    const eventWrapper = wrapper.parents(".matches-event-wrapper").first();
    const matchEvent = wrapper.find(".match-event").first();
    const eventHeadline = eventWrapper.find(".event-headline-wrapper").first();
    const eventId =
      attrInteger(matchEvent, "data-event-id") ??
      attrInteger(wrapper, "data-event-id") ??
      attrInteger(eventHeadline, "data-event-id");
    const eventName =
      (matchEvent.attr("data-event-headline") ??
        eventHeadline.attr("data-event-headline") ??
        cleanText(eventHeadline.find(".event-headline-text").first())) ||
      null;
    const lan = wrapper.attr("lan")?.toLowerCase();
    const eventType =
      cleanText(eventHeadline.find(".event-type-tag").first()) ||
      (lan === "true" ? "Lan" : lan === "false" ? "Online" : wrapper.attr("data-eventtype")) ||
      null;
    const isLive = wrapper.attr("live")?.toLowerCase() === "true";
    const unix = attrInteger(wrapper.find(".match-time").first(), "data-unix");

    matches.push({
      match_id: matchId,
      url,
      event_id: eventId,
      event_name: eventName || null,
      event_type: eventType,
      start_time: unixToIso(unix),
      status: isLive ? "live" : "upcoming",
      best_of: cleanText(wrapper.find(".match-meta").first()) || null,
      stars: attrInteger(wrapper, "data-stars"),
      teams: [
        { id: attrInteger(wrapper, "team1"), name: team1, score: null, winner: null },
        { id: attrInteger(wrapper, "team2"), name: team2, score: null, winner: null }
      ]
    });
  });

  return deduplicateMatches(matches);
}

export function parseResults(html: string, now = Date.now()): HltvMatch[] {
  const $ = load(html);
  const matches: HltvMatch[] = [];

  $(".result-con").each((_index, element) => {
    const result = $(element);
    const link = result.find("a.a-reset").first();
    const url = absoluteUrl(link.attr("href"));
    const matchId = extractMatchId(link.attr("href"));
    if (!url || matchId === null) {
      return;
    }

    const teamCells = result.find(".team-cell");
    const teamNameElements = teamCells.find(".team");
    if (teamNameElements.length < 2) {
      return;
    }

    const scoreWon = parseInteger(cleanText(result.find(".result-score .score-won").first()));
    const scoreLost = parseInteger(cleanText(result.find(".result-score .score-lost").first()));
    const teams = teamScore(teamCells, scoreWon, scoreLost);
    if (teams.length !== 2) {
      return;
    }

    const unix = attrInteger(result, "data-zonedgrouping-entry-unix");
    matches.push({
      match_id: matchId,
      url,
      event_id: null,
      event_name: cleanText(result.find(".event-name").first()) || null,
      event_type: null,
      start_time: unixToIso(unix),
      status: "finished",
      best_of: cleanText(result.find(".map-text").first()) || null,
      stars: result.find(".stars .fa-star.star").length || null,
      teams
    });
  });

  return deduplicateMatches(matches);
}

export function deduplicateMatches(matches: HltvMatch[]): HltvMatch[] {
  const seen = new Set<number>();
  return matches.filter(match => {
    if (seen.has(match.match_id)) {
      return false;
    }
    seen.add(match.match_id);
    return true;
  });
}

export function filterMatches(
  matches: HltvMatch[],
  options: { team?: string; event_id?: number; from?: string; to?: string }
): HltvMatch[] {
  const team = options.team?.trim().toLowerCase();
  const from = options.from ? Date.parse(options.from) : null;
  const to = options.to ? Date.parse(options.to) : null;

  return matches.filter(match => {
    if (team && !match.teams.some(item => item.name.toLowerCase() === team)) {
      return false;
    }
    if (options.event_id !== undefined && match.event_id !== options.event_id) {
      return false;
    }
    const matchTime = match.start_time ? Date.parse(match.start_time) : null;
    if (matchTime !== null && Number.isFinite(matchTime)) {
      if (from !== null && matchTime < from) {
        return false;
      }
      if (to !== null && matchTime > to) {
        return false;
      }
    }
    return true;
  });
}




