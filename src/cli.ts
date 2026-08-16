#!/usr/bin/env node
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { loadConfig } from "./config.js";
import { HltvHtmlDataSource } from "./hltv/hltv-data-source.js";
import { createMcpServer } from "./mcp/server.js";

async function main(): Promise<void> {
  const config = loadConfig();
  const dataSource = new HltvHtmlDataSource(config);
  const server = createMcpServer(dataSource);
  const shutdown = async () => {
    dataSource.close();
    await server.close();
  };
  process.once("SIGINT", () => void shutdown());
  process.once("SIGTERM", () => void shutdown());
  await server.connect(new StdioServerTransport());
  console.error("hltv-csgo-mcp 0.1.0 running on stdio");
}

main().catch(error => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
