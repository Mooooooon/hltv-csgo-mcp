import { load } from "cheerio";
import type { EntityType, SearchCandidate } from "../domain/types.js";
import { absoluteUrl, cleanText } from "./html-utils.js";

const entityTypes = new Set<EntityType>(["player", "team", "event"]);

export function parseSearchResults(html: string): SearchCandidate[] {
  const $ = load(html);
  const candidates: SearchCandidate[] = [];
  const seen = new Set<string>();

  $("a[data-result-type]").each((_index, element) => {
    const link = $(element);
    const rawType = link.attr("data-result-type")?.toLowerCase() as EntityType | undefined;
    if (!rawType || !entityTypes.has(rawType)) {
      return;
    }

    const id = Number(link.attr("data-result-id"));
    const url = absoluteUrl(link.attr("href"));
    if (!Number.isFinite(id) || !url) {
      return;
    }

    const key = `${rawType}:${id}`;
    if (seen.has(key)) {
      return;
    }
    seen.add(key);

    const name = cleanText(link);
    if (!name) {
      return;
    }

    candidates.push({
      entity_type: rawType,
      id,
      name,
      url,
      description: null
    });
  });

  return candidates;
}
