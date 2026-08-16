import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import * as z from "zod/v4";
import type { DataEnvelope, HltvDataSource } from "../domain/types.js";

const coverageStatus = z.enum(["complete", "partial", "unavailable"]);
const candidateSchema = z.object({
  entity_type: z.enum(["team", "player", "event"]),
  id: z.number(),
  name: z.string(),
  url: z.string(),
  description: z.string().nullable()
});
const sourceSchema = z.object({
  provider: z.literal("HLTV"),
  backend: z.literal("html"),
  page_url: z.string(),
  fetched_at: z.string(),
  cache_status: z.enum(["fresh", "miss", "stale"]),
  is_stale: z.boolean(),
  stale_age_seconds: z.number().nullable(),
  attribution: z.literal("Data from HLTV.org"),
  license: z.string()
});
const envelopeShape = {
  ok: z.boolean(),
  data: z.unknown().nullable(),
  coverage: z.record(z.string(), coverageStatus),
  warnings: z.array(z.string()),
  source: sourceSchema.nullable(),
  error: z
    .object({
      code: z.enum([
        "not_found",
        "ambiguous",
        "invalid_input",
        "rate_limited",
        "upstream_unavailable",
        "parse_failed"
      ]),
      message: z.string(),
      retry_after_seconds: z.number().nullable(),
      candidates: z.array(candidateSchema)
    })
    .nullable()
};

const isoDate = z
  .string()
  .refine(value => !Number.isNaN(Date.parse(value)), "Must be an ISO 8601 date-time.");
const annotations = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: true
} as const;

function toolResult<T>(envelope: DataEnvelope<T>) {
  const structuredContent = JSON.parse(JSON.stringify(envelope)) as Record<string, unknown>;
  return {
    content: [{ type: "text" as const, text: JSON.stringify(envelope, null, 2) }],
    structuredContent,
    ...(envelope.ok ? {} : { isError: true })
  };
}

export function createMcpServer(dataSource: HltvDataSource): McpServer {
  const server = new McpServer(
    { name: "hltv-csgo-mcp", version: "0.1.0" },
    {
      instructions:
        "Read-only Counter-Strike schedules and results from HLTV.org. Use search_hltv_entities when the exact team name is uncertain. Use list_hltv_matches for schedule/result questions and get_hltv_match for one match's maps and streams. Never guess missing fields: inspect coverage and warnings. Attribute answers to the returned HLTV page and report fetched_at."
    }
  );

  server.registerTool(
    "search_hltv_entities",
    {
      title: "Search HLTV teams, players, and events",
      description:
        "Search HLTV.org for Counter-Strike teams, players, or events. Use this before filtering matches by team when the exact HLTV display name is not already known.",
      inputSchema: {
        query: z.string().trim().min(2).max(100).describe("Human-readable name or alias."),
        types: z
          .array(z.enum(["team", "player", "event"]))
          .min(1)
          .max(3)
          .optional()
          .describe("Optional entity type filter."),
        limit: z.number().int().min(1).max(10).default(5)
      },
      outputSchema: envelopeShape,
      annotations
    },
    async input => toolResult(await dataSource.searchEntities(input))
  );

  server.registerTool(
    "list_hltv_matches",
    {
      title: "List Counter-Strike matches",
      description:
        "List upcoming, live, or finished Counter-Strike matches from HLTV.org. Filter by exact team display name, event id, date range, and limit.",
      inputSchema: {
        kind: z
          .enum(["upcoming", "live", "results", "all"])
          .default("upcoming")
          .describe("Which match set to load."),
        team: z
          .string()
          .trim()
          .min(1)
          .max(100)
          .optional()
          .describe("Exact HLTV team display name, e.g. 'Natus Vincere'."),
        event_id: z
          .number()
          .int()
          .positive()
          .optional()
          .describe("HLTV event id from search_hltv_entities."),
        from: isoDate.optional().describe("Earliest ISO 8601 match start time."),
        to: isoDate.optional().describe("Latest ISO 8601 match start time."),
        limit: z.number().int().min(1).max(50).default(10)
      },
      outputSchema: envelopeShape,
      annotations
    },
    async input => toolResult(await dataSource.listMatches(input))
  );

  server.registerTool(
    "get_hltv_match",
    {
      title: "Get HLTV match details",
      description:
        "Get one HLTV match page's teams, score, event, start time, maps, and streams from an exact match URL returned by list_hltv_matches.",
      inputSchema: {
        url: z
          .string()
          .url()
          .regex(
            /^https:\/\/(?:www\.)?hltv\.org\/matches\/\d+\//i,
            "Must be an HLTV match URL."
          )
          .describe("Exact HLTV match URL returned by list_hltv_matches.")
      },
      outputSchema: envelopeShape,
      annotations
    },
    async ({ url }) => toolResult(await dataSource.getMatch(url))
  );

  return server;
}
