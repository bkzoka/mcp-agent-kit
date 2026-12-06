export type JsonRpcId = string | number | null;

export interface JsonRpcRequest {
  jsonrpc: "2.0";
  id?: JsonRpcId;
  method: string;
  params?: unknown;
}

export interface JsonRpcErrorObject {
  code: number;
  message: string;
  data?: unknown;
}

export interface JsonRpcSuccess {
  jsonrpc: "2.0";
  id: JsonRpcId;
  result: unknown;
}

export interface JsonRpcFailure {
  jsonrpc: "2.0";
  id: JsonRpcId;
  error: JsonRpcErrorObject;
}

export type JsonRpcResponse = JsonRpcSuccess | JsonRpcFailure;

export interface TextContent {
  type: "text";
  text: string;
}

export type Content = TextContent;

export interface ToolCallResult {
  content: Content[];
  isError?: boolean;
}

export interface McpTool {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  handler: (args: Record<string, unknown>) => ToolCallResult | Promise<ToolCallResult>;
}

export const ErrorCode = {
  PARSE_ERROR: -32700,
  INVALID_REQUEST: -32600,
  METHOD_NOT_FOUND: -32601,
  INVALID_PARAMS: -32602,
  INTERNAL_ERROR: -32603,
} as const;

export function textContent(text: string): TextContent {
  return { type: "text", text };
}

export function textResult(text: string, isError = false): ToolCallResult {
  return { content: [textContent(text)], isError };
}

export function jsonResult(value: unknown, isError = false): ToolCallResult {
  return { content: [textContent(JSON.stringify(value, null, 2))], isError };
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Valida `args` contra o `inputSchema` da ferramenta (subconjunto de JSON
 * Schema: `required`, tipos `string`/`number`/`integer`/`boolean`/`array`/
 * `object` e `additionalProperties: false`). Devolve a lista de erros;
 * vazia = válido. Não executa nada — o servidor chama antes do handler.
 */
export function validateToolArguments(
  tool: McpTool,
  args: Record<string, unknown>,
): string[] {
  const errors: string[] = [];
  const schema = tool.inputSchema;
  if (!isRecord(schema) || schema.type !== "object") return errors;

  const properties = isRecord(schema.properties) ? schema.properties : {};
  const required = Array.isArray(schema.required)
    ? schema.required.filter((key): key is string => typeof key === "string")
    : [];

  for (const key of required) {
    if (!(key in args)) errors.push(`argumento obrigatório ausente: '${key}'`);
  }

  for (const [key, value] of Object.entries(args)) {
    const prop = properties[key];
    if (prop === undefined) {
      if (schema.additionalProperties === false) {
        errors.push(`argumento desconhecido: '${key}'`);
      }
      continue;
    }
    errors.push(...checkValueType(key, value, prop));
  }

  return errors;
}

function checkValueType(key: string, value: unknown, schema: unknown): string[] {
  if (!isRecord(schema) || typeof schema.type !== "string") return [];
  const type = schema.type;
  const ok = type === "string"
    ? typeof value === "string"
    : type === "number"
    ? typeof value === "number" && !Number.isNaN(value)
    : type === "integer"
    ? typeof value === "number" && Number.isInteger(value)
    : type === "boolean"
    ? typeof value === "boolean"
    : type === "array"
    ? Array.isArray(value)
    : type === "object"
    ? isRecord(value)
    : true;
  if (!ok) return [`argumento '${key}' deve ser do tipo ${type}`];

  if (type === "array" && Array.isArray(value) && isRecord(schema.items)) {
    const itemErrors: string[] = [];
    value.forEach((item, index) => {
      itemErrors.push(...checkValueType(`${key}[${index}]`, item, schema.items));
    });
    return itemErrors;
  }
  return [];
}
