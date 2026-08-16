import type { Cheerio } from "cheerio";
import type { AnyNode } from "domhandler";

export const HLTV_BASE_URL = "https://www.hltv.org";

export function cleanText($element: Cheerio<AnyNode>): string {
  return $element.text().replace(/\s+/g, " ").trim();
}

export function attrInteger($element: Cheerio<AnyNode>, name: string): number | null {
  const raw = $element.attr(name);
  if (!raw) {
    return null;
  }
  const value = Number.parseInt(raw.replace(/[^\d.-]/g, ""), 10);
  return Number.isFinite(value) ? value : null;
}

export function parseInteger(value: string | null | undefined): number | null {
  const cleaned = value?.replace(/[^\d.-]/g, "");
  if (!cleaned) {
    return null;
  }
  const number = Number(cleaned);
  return Number.isFinite(number) ? Math.trunc(number) : null;
}

export function absoluteUrl(value: string | undefined, base = HLTV_BASE_URL): string | null {
  if (!value) {
    return null;
  }
  try {
    return new URL(value, base).toString();
  } catch {
    return null;
  }
}

export function unixToIso(value: number | null | undefined): string | null {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return null;
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

export function extractMatchId(url: string | null | undefined): number | null {
  if (!url) {
    return null;
  }
  const match = url.match(/\/matches\/(\d+)/i);
  return match ? Number(match[1]) : null;
}

export function extractTeamId(url: string | null | undefined): number | null {
  if (!url) {
    return null;
  }
  const match = url.match(/\/team\/(\d+)/i);
  return match ? Number(match[1]) : null;
}

export function extractEventId(url: string | null | undefined): number | null {
  if (!url) {
    return null;
  }
  const match = url.match(/\/events\/(\d+)/i);
  return match ? Number(match[1]) : null;
}

export function normalizeMatchUrl(value: string): string | null {
  const url = absoluteUrl(value);
  if (!url) {
    return null;
  }
  const parsed = new URL(url);
  if (parsed.hostname.toLowerCase() !== "www.hltv.org" && parsed.hostname.toLowerCase() !== "hltv.org") {
    return null;
  }
  if (!/^\/matches\/\d+\//i.test(parsed.pathname)) {
    return null;
  }
  return parsed.toString();
}

