import { InMemoryStore } from "./memory.ts";
import { jsonResult, type McpTool, textResult } from "./mcp/protocol.ts";

function requireString(args: Record<string, unknown>, key: string): string {
  const value = args[key];
  if (typeof value !== "string" || value.length === 0) {
    throw new Error(`argumento '${key}' deve ser uma string não vazia`);
  }
  return value;
}

function optionalStringArray(args: Record<string, unknown>, key: string): string[] {
  const value = args[key];
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.some((item) => typeof item !== "string")) {
    throw new Error(`argumento '${key}' deve ser uma lista de strings`);
  }
  return value as string[];
}

function requireNumber(args: Record<string, unknown>, key: string): number {
  const value = args[key];
  if (typeof value !== "number" || Number.isNaN(value)) {
    throw new Error(`argumento '${key}' deve ser um número`);
  }
  return value;
}

export function createMemoryTools(store: InMemoryStore): McpTool[] {
  return [
    {
      name: "memory_set",
      description: "Guarda um valor de texto associado a uma chave.",
      inputSchema: {
        type: "object",
        properties: {
          key: { type: "string" },
          value: { type: "string" },
          tags: { type: "array", items: { type: "string" } },
        },
        required: ["key", "value"],
        additionalProperties: false,
      },
      handler(args) {
        const key = requireString(args, "key");
        const value = requireString(args, "value");
        const tags = optionalStringArray(args, "tags");
        return jsonResult(store.set(key, value, tags));
      },
    },
    {
      name: "memory_get",
      description: "Recupera o valor guardado para uma chave.",
      inputSchema: {
        type: "object",
        properties: { key: { type: "string" } },
        required: ["key"],
        additionalProperties: false,
      },
      handler(args) {
        const entry = store.get(requireString(args, "key"));
        return entry ? jsonResult(entry) : textResult("não encontrado", true);
      },
    },
    {
      name: "memory_delete",
      description: "Remove uma chave da memória.",
      inputSchema: {
        type: "object",
        properties: { key: { type: "string" } },
        required: ["key"],
        additionalProperties: false,
      },
      handler(args) {
        const removed = store.delete(requireString(args, "key"));
        return jsonResult({ removed });
      },
    },
    {
      name: "memory_list",
      description: "Lista todas as entradas da memória.",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      handler() {
        return jsonResult(store.list());
      },
    },
    {
      name: "memory_search",
      description: "Busca entradas por chave, valor ou tag.",
      inputSchema: {
        type: "object",
        properties: { query: { type: "string" } },
        required: ["query"],
        additionalProperties: false,
      },
      handler(args) {
        return jsonResult(store.search(requireString(args, "query")));
      },
    },
  ];
}

export function createUtilityTools(): McpTool[] {
  return [
    {
      name: "echo",
      description: "Devolve a mensagem recebida.",
      inputSchema: {
        type: "object",
        properties: { message: { type: "string" } },
        required: ["message"],
        additionalProperties: false,
      },
      handler(args) {
        return textResult(requireString(args, "message"));
      },
    },
    {
      name: "add",
      description: "Soma dois números.",
      inputSchema: {
        type: "object",
        properties: { a: { type: "number" }, b: { type: "number" } },
        required: ["a", "b"],
        additionalProperties: false,
      },
      handler(args) {
        const a = requireNumber(args, "a");
        const b = requireNumber(args, "b");
        return jsonResult({ result: a + b });
      },
    },
    {
      name: "now",
      description: "Retorna a data/hora atual em ISO 8601.",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      handler() {
        return jsonResult({ now: new Date().toISOString() });
      },
    },
  ];
}
