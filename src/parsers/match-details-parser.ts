import { load, type Cheerio, type CheerioAPI } from "cheerio";
import type { AnyNode } from "domhandler";
import type {
  HltvMatchDetails,
  HltvMatchMap,
  HltvStream,
  MatchStatus,
  MatchTeam
} from "../domain/types.js";
import {
  absoluteUrl,
  attrInteger,
  cleanText,
  extractEventId,
  extractMatchId,
  extractTeamId,
  parseInteger,
  unixToIso
} from "./html-utils.js";

function parseTeam($root: CheerioAPI, selector: string): MatchTeam | null {
  const gradient = $root(selector).first();
  const link = gradient.find("a").first();
  const name = cleanText(gradient.find(".teamName").first());
  if (!name) {
    return null;
  }

  const won = gradient.find(".won").first();
  const lost = gradient.find(".lost").first();
  const scoreElement = won.length > 0 ? won : lost;
  return {
    id: extractTeamId(link.attr("href")),
    name,
    score: parseInteger(cleanText(scoreElement)),
    winner: won.length > 0 ? true : lost.length > 0 ? false : null
  };
}

function parseMap($map: Cheerio<AnyNode>): HltvMatchMap | null {
  const left = $map.find(".results-left").first();
  const right = $map.find(".results-right").first();
  if (left.length === 0 && right.length === 0) {
    return null;
  }
  return {
    map_name: cleanText($map.find(".mapname").first()) || $map.find("img.minimap").attr("title") || null,
    team1: cleanText(left.find(".results-teamname").first()) || null,
    team1_score: parseInteger(cleanText(left.find(".results-team-score").first())),
    team1_won: left.hasClass("won") ? true : left.length > 0 ? false : null,
    team2: cleanText(right.find(".results-teamname").first()) || null,
    team2_score: parseInteger(cleanText(right.find(".results-team-score").first())),
    team2_won: right.hasClass("won") ? true : right.length > 0 ? false : null
  };
}

function parseStream($stream: Cheerio<AnyNode>): HltvStream | null {
  const embed = $stream.find(".stream-box-embed").first();
  if (embed.length === 0) {
    return null;
  }
  return {
    name: cleanText(embed) || null,
    url: embed.attr("data-stream-embed") ?? null,
    viewers: parseInteger(cleanText($stream.find(".viewers").first()))
  };
}

function detectStatus(
  teams: MatchTeam[],
  countdownText: string,
  startTime: string | null,
  now: number
): MatchStatus {
  if (teams.some(team => team.winner === true)) {
    return "finished";
  }
  const normalized = countdownText.toLowerCase();
  if (normalized.includes("live")) {
    return "live";
  }
  if (startTime && Date.parse(startTime) > now) {
    return "upcoming";
  }
  return "unknown";
}

export function parseMatchDetails(html: string, url: string, now = Date.now()): HltvMatchDetails | null {
  const $ = load(html);
  const page = $(".match-page").first();
  if (page.length === 0) {
    return null;
  }

  const matchId = extractMatchId(url);
  if (matchId === null) {
    return null;
  }

  const team1 = parseTeam($, ".teamsBox .team1-gradient");
  const team2 = parseTeam($, ".teamsBox .team2-gradient");
  if (!team1 || !team2) {
    return null;
  }

  const eventLink = $(".teamsBox .timeAndEvent .event a").first();
  const timeElement = $(".teamsBox .timeAndEvent .time").first();
  const startTime = unixToIso(attrInteger(timeElement, "data-unix"));
  const countdownText = cleanText($(".teamsBox .timeAndEvent .countdown").first());
  const format = cleanText($(".preformatted-text").first()) || null;

  const maps = $(".mapholder")
    .map((_index, element) => parseMap($(element)))
    .get()
    .filter((map): map is HltvMatchMap => map !== null);
  const streams = $(".stream-box")
    .map((_index, element) => parseStream($(element)))
    .get()
    .filter((stream): stream is HltvStream => stream !== null);

  return {
    match_id: matchId,
    url: absoluteUrl(url) ?? url,
    event_id: extractEventId(eventLink.attr("href")),
    event_name: cleanText(eventLink) || null,
    event_type: format?.match(/\((LAN|Online)\)/i)?.[1] ?? null,
    start_time: startTime,
    status: detectStatus([team1, team2], countdownText, startTime, now),
    format,
    teams: [team1, team2],
    maps,
    streams
  };
}
