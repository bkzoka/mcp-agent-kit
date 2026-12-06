import { InMemoryStore } from "../src/memory.ts";
import { McpServer, serveStdio } from "../src/mcp/server.ts";
import { createMemoryTools, createUtilityTools } from "../src/tools.ts";

const store = new InMemoryStore();
const server = new McpServer({ name: "mcp-agent-kit", version: "1.0.0" });

for (const tool of [...createMemoryTools(store), ...createUtilityTools()]) {
  server.registerTool(tool);
}

await serveStdio(server);
