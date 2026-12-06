import { InMemoryStore } from "../src/memory.ts";
import { McpServer } from "../src/mcp/server.ts";
import type { JsonRpcFailure, JsonRpcResponse, JsonRpcSuccess } from "../src/mcp/protocol.ts";
import { textResult } from "../src/mcp/protocol.ts";
import { createMemoryTools, createUtilityTools } from "../src/tools.ts";

function expectSuccess(response: JsonRpcResponse | null): JsonRpcSuccess {
  if (response === null || !("result" in response)) {
    throw new Error(`esperava sucesso, veio: ${JSON.stringify(response)}`);
  }
  return response;
}

function expectFailure(response: JsonRpcResponse | null): JsonRpcFailure {
  if (response === null || !("error" in response)) {
    throw new Error(`esperava falha, veio: ${JSON.stringify(response)}`);
  }
  return response;
}

function assert(condition: unknown, message: string): void {
  if (!condition) throw new Error(`falhou: ${message}`);
}

function build(): McpServer {
  const store = new InMemoryStore();
  const server = new McpServer({ name: "mcp-agent-kit", version: "1.0.0" });
  for (const tool of [...createMemoryTools(store), ...createUtilityTools()]) {
    server.registerTool(tool);
  }
  return server;
}

async function callTool(
  server: McpServer,
  id: number,
  name: string,
  args: Record<string, unknown>,
): Promise<JsonRpcSuccess> {
  const response = await server.handle({
    jsonrpc: "2.0",
    id,
    method: "tools/call",
    params: { name, arguments: args },
  });
  return expectSuccess(response);
}

function toolResult(response: JsonRpcSuccess): { isError?: boolean; content: { text: string }[] } {
  return response.result as { isError?: boolean; content: { text: string }[] };
}

Deno.test("initialize negocia versão e serverInfo", async () => {
  const response = expectSuccess(
    await build().handle({ jsonrpc: "2.0", id: 1, method: "initialize", params: {} }),
  );
  const result = response.result as { protocolVersion: string; serverInfo: { name: string } };
  assert(result.protocolVersion === "2024-11-05", "versão do protocolo");
  assert(result.serverInfo.name === "mcp-agent-kit", "nome do servidor");
});

Deno.test("tools/list expõe nomes e inputSchema", async () => {
  const response = expectSuccess(
    await build().handle({ jsonrpc: "2.0", id: 2, method: "tools/list" }),
  );
  const tools = (response.result as { tools: { name: string; inputSchema: unknown }[] }).tools;
  const names = tools.map((tool) => tool.name);
  assert(names.includes("memory_set") && names.includes("add"), "ferramentas presentes");
  const set = tools.find((tool) => tool.name === "memory_set");
  assert(set && typeof set.inputSchema === "object", "memory_set tem schema");
});

Deno.test("memory_set + memory_get faz round-trip", async () => {
  const server = build();
  await callTool(server, 3, "memory_set", { key: "cor", value: "azul" });
  const got = await callTool(server, 4, "memory_get", { key: "cor" });
  const content = got.result as { content: { text: string }[] };
  assert(content.content[0].text.includes("azul"), "texto contém o valor");
});

Deno.test("add soma os argumentos", async () => {
  const response = await callTool(build(), 5, "add", { a: 2, b: 3 });
  const content = response.result as { content: { text: string }[] };
  assert(content.content[0].text.includes("5"), "resultado 5");
});

Deno.test("ferramenta desconhecida vira isError", async () => {
  const response = await callTool(build(), 6, "nope", {});
  const result = response.result as { isError?: boolean; content: { text: string }[] };
  assert(result.isError === true, "marcado como erro");
  assert(result.content[0].text.includes("desconhecida"), "explica");
});

Deno.test("argumento inválido vira isError sem derrubar o servidor", async () => {
  const response = await callTool(build(), 7, "add", { a: "x", b: 1 });
  const result = response.result as { isError?: boolean };
  assert(result.isError === true, "erro de ferramenta");
});

Deno.test("método desconhecido retorna -32601", async () => {
  const response = expectFailure(
    await build().handle({ jsonrpc: "2.0", id: 8, method: "foo/bar" }),
  );
  assert(response.error.code === -32601, "código correto");
});

Deno.test("params inválidos em tools/call retorna -32602", async () => {
  const response = expectFailure(
    await build().handle({
      jsonrpc: "2.0",
      id: 9,
      method: "tools/call",
      params: { arguments: {} },
    }),
  );
  assert(response.error.code === -32602, "código correto");
});

Deno.test("notificação não gera resposta", async () => {
  const response = await build().handle({ jsonrpc: "2.0", method: "notifications/initialized" });
  assert(response === null, "null para notificação");
});

Deno.test("JSON malformado retorna -32700", async () => {
  const response = expectFailure(await build().handleLine("{isto não é json"));
  assert(response.error.code === -32700, "código de parse");
});

Deno.test("argumento obrigatório ausente é rejeitado antes de executar", async () => {
  const response = await callTool(build(), 10, "add", { a: 2 });
  const result = toolResult(response);
  assert(result.isError === true, "erro de ferramenta");
  assert(result.content[0].text.includes("'b'"), "cita o argumento ausente");
});

Deno.test("argumento extra é rejeitado (additionalProperties: false)", async () => {
  const response = await callTool(build(), 11, "add", { a: 2, b: 3, c: 4 });
  const result = toolResult(response);
  assert(result.isError === true, "erro de ferramenta");
  assert(result.content[0].text.includes("desconhecido"), "cita o argumento extra");
});

Deno.test("arguments não-objeto é rejeitado", async () => {
  const response = await build().handle({
    jsonrpc: "2.0",
    id: 12,
    method: "tools/call",
    params: { name: "add", arguments: "x" },
  });
  const result = toolResult(expectSuccess(response));
  assert(result.isError === true, "erro de ferramenta");
  assert(result.content[0].text.includes("objeto"), "explica que arguments deve ser objeto");
});

Deno.test("validação acontece antes da execução do handler", async () => {
  const server = new McpServer({ name: "t", version: "0.0.0" });
  let called = false;
  server.registerTool({
    name: "probe",
    description: "só para testar a validação",
    inputSchema: {
      type: "object",
      properties: { x: { type: "string" } },
      required: ["x"],
      additionalProperties: false,
    },
    handler: () => {
      called = true;
      return textResult("ok");
    },
  });
  const response = await server.handle({
    jsonrpc: "2.0",
    id: 13,
    method: "tools/call",
    params: { name: "probe", arguments: {} },
  });
  const result = toolResult(expectSuccess(response));
  assert(result.isError === true, "rejeitado por falta do argumento obrigatório");
  assert(!called, "handler não executou");
});
