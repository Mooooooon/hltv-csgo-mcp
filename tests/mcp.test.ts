import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { describe, expect, it } from "vitest";
import type {
  DataEnvelope,
  HltvDataSource,
  HltvMatchDetails,
  MatchList,
  SearchResult,
  SourceInfo
} from "../src/domain/types.js";
import { createMcpServer } from "../src/mcp/server.js";

const sourceInfo: SourceInfo = {
  provider: "HLTV",
  backend: "html",
  page_url: "https://www.hltv.org/matches/100/team-a-vs-team-b",
  fetched_at: "2026-08-16T00:00:00Z",
  cache_status: "fresh",
  is_stale: false,
  stale_age_seconds: null,
  attribution: "Data from HLTV.org",
  license: "Subject to HLTV.org terms"
};

function envelope<T>(data: T): DataEnvelope<T> {
  return {
    ok: true,
    data,
    coverage: { data: "complete" },
    warnings: [],
    source: sourceInfo,
    error: null
  };
}

const dataSource: HltvDataSource = {
  searchEntities: async options =>
    envelope<SearchResult>({
      query: options.query,
      candidates: [
        {
          entity_type: "team",
          id: 4608,
          name: "Natus Vincere",
          url: "https://www.hltv.org/team/4608/natus-vincere",
          description: null
        }
      ]
    }),
  listMatches: async options =>
    envelope<MatchList>({
      kind: options.kind,
      matches: []
    }),
  getMatch: async () => envelope({} as HltvMatchDetails),
  close: () => undefined
};

describe("MCP server", () => {
  it("exposes three read-only HLTV tools and returns validated structured content", async () => {
    const server = createMcpServer(dataSource);
    const client = new Client({ name: "test-client", version: "1.0.0" });
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    await server.connect(serverTransport);
    await client.connect(clientTransport);

    const tools = await client.listTools();
    expect(tools.tools.map(tool => tool.name).sort()).toEqual([
      "get_hltv_match",
      "list_hltv_matches",
      "search_hltv_entities"
    ]);
    expect(tools.tools.every(tool => tool.annotations?.readOnlyHint === true)).toBe(true);

    const result = await client.callTool({
      name: "list_hltv_matches",
      arguments: { kind: "upcoming", limit: 3 }
    });
    expect(result.structuredContent).toMatchObject({ ok: true });
    await client.close();
    await server.close();
  });
});
