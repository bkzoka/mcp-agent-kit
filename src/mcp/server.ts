import {
  ErrorCode,
  isRecord,
  type JsonRpcFailure,
  type JsonRpcId,
  type JsonRpcRequest,
  type JsonRpcResponse,
  type JsonRpcSuccess,
  type McpTool,
  type ToolCallResult,
  textResult,
  validateToolArguments,
} from "./protocol.ts";

export interface McpServerOptions {
  name: string;
  version: string;
}

const PROTOCOL_VERSION = "2024-11-05";

export class McpServer {
  readonly name: string;
  readonly version: string;
  #tools = new Map<string, McpTool>();

  constructor(options: McpServerOptions) {
    this.name = options.name;
    this.version = options.version;
  }

  registerTool(tool: McpTool): this {
    if (this.#tools.has(tool.name)) {
      throw new Error(`ferramenta já registrada: ${tool.name}`);
    }
    this.#tools.set(tool.name, tool);
    return this;
  }

  listTools(): McpTool[] {
    return [...this.#tools.values()];
  }

  /** Processa um objeto JSON-RPC. Notificações (sem `id`) devolvem `null`. */
  async handle(message: unknown): Promise<JsonRpcResponse | null> {
    if (!isRecord(message)) {
      return failure(null, ErrorCode.INVALID_REQUEST, "mensagem deve ser um objeto");
    }
    if (message.jsonrpc !== "2.0" || typeof message.method !== "string") {
      return failure(idOf(message), ErrorCode.INVALID_REQUEST, "JSON-RPC 2.0 inválido");
    }

    const request = message as unknown as JsonRpcRequest;
    const hasId = Object.prototype.hasOwnProperty.call(message, "id");
    if (!hasId) {
      return null;
    }
    const id = idOf(message);

    try {
      return await this.#dispatch(request, id);
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      return failure(id, ErrorCode.INTERNAL_ERROR, detail);
    }
  }

  /** Processa uma linha crua, devolvendo erro de parse quando necessário. */
  async handleLine(line: string): Promise<JsonRpcResponse | null> {
    let parsed: unknown;
    try {
      parsed = JSON.parse(line);
    } catch {
      return failure(null, ErrorCode.PARSE_ERROR, "JSON inválido");
    }
    return await this.handle(parsed);
  }

  async #dispatch(request: JsonRpcRequest, id: JsonRpcId): Promise<JsonRpcResponse | null> {
    switch (request.method) {
      case "initialize":
        return success(id, {
          protocolVersion: PROTOCOL_VERSION,
          capabilities: { tools: {} },
          serverInfo: { name: this.name, version: this.version },
        });

      case "ping":
        return success(id, {});

      case "tools/list":
        return success(id, {
          tools: this.listTools().map(({ name, description, inputSchema }) => ({
            name,
            description,
            inputSchema,
          })),
        });

      case "tools/call":
        return await this.#callTool(request, id);

      default:
        return failure(id, ErrorCode.METHOD_NOT_FOUND, `método desconhecido: ${request.method}`);
    }
  }

  async #callTool(request: JsonRpcRequest, id: JsonRpcId): Promise<JsonRpcResponse> {
    const params = request.params;
    if (!isRecord(params) || typeof params.name !== "string") {
      return failure(id, ErrorCode.INVALID_PARAMS, "params.name é obrigatório");
    }

    const tool = this.#tools.get(params.name);
    if (!tool) {
      return success(id, textResult(`ferramenta desconhecida: ${params.name}`, true));
    }

    if (params.arguments !== undefined && !isRecord(params.arguments)) {
      return success(
        id,
        textResult(`'arguments' deve ser um objeto para '${tool.name}'`, true),
      );
    }
    const args = isRecord(params.arguments) ? params.arguments : {};

    // Validação do schema antes de qualquer execução: argumentos inválidos
    // nunca chegam ao handler.
    const errors = validateToolArguments(tool, args);
    if (errors.length > 0) {
      return success(
        id,
        textResult(`argumentos inválidos para '${tool.name}': ${errors.join("; ")}`, true),
      );
    }

    try {
      const result: ToolCallResult = await tool.handler(args);
      return success(id, result);
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      return success(id, textResult(detail, true));
    }
  }
}

function idOf(message: Record<string, unknown>): JsonRpcId {
  const id = message.id;
  return typeof id === "string" || typeof id === "number" ? id : null;
}

function success(id: JsonRpcId, result: unknown): JsonRpcSuccess {
  return { jsonrpc: "2.0", id, result };
}

function failure(id: JsonRpcId, code: number, message: string): JsonRpcFailure {
  return { jsonrpc: "2.0", id, error: { code, message } };
}

/** Lê JSON-RPC (um objeto por linha) do stdin e escreve as respostas no stdout. */
export async function serveStdio(server: McpServer): Promise<void> {
  const decoder = new TextDecoder();
  const encoder = new TextEncoder();

  const respond = async (line: string): Promise<void> => {
    if (!line.trim()) return;
    const response = await server.handleLine(line);
    if (response) {
      await Deno.stdout.write(encoder.encode(`${JSON.stringify(response)}\n`));
    }
  };

  let buffer = "";
  for await (const chunk of Deno.stdin.readable) {
    buffer += decoder.decode(chunk, { stream: true });
    let newline = buffer.indexOf("\n");
    while (newline >= 0) {
      const line = buffer.slice(0, newline);
      buffer = buffer.slice(newline + 1);
      await respond(line);
      newline = buffer.indexOf("\n");
    }
  }

  buffer += decoder.decode();
  if (buffer.trim()) {
    await respond(buffer);
  }
}
