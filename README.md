# 🧰 mcp-agent-kit

> Servidor [MCP](https://modelcontextprotocol.io) mínimo em Deno: JSON-RPC 2.0 sobre stdio, ferramentas de memória e utilitários. Zero dependências, pronto para plugar em qualquer cliente MCP (Claude Desktop, Cursor, agentes próprios).

## O que tem

- **Transporte stdio** — um objeto JSON-RPC por linha, como o MCP espera.
- **Métodos**: `initialize`, `ping`, `tools/list`, `tools/call` (+ notificações ignoradas).
- **Ferramentas de memória**: `memory_set`, `memory_get`, `memory_delete`, `memory_list`, `memory_search`.
- **Utilitários**: `echo`, `add`, `now`.
- **Erros corretos**: `-32700` parse, `-32600` request inválido, `-32601` método, `-32602` params, `-32603` interno; erros de ferramenta viram `isError: true` no resultado.
- **Validação de schema**: antes de executar, os argumentos são validados contra o `inputSchema` da ferramenta (obrigatórios, tipos e `additionalProperties: false`); argumento inválido vira `isError: true` com mensagem clara, sem chegar ao handler.

## Rodando como servidor MCP

```bash
deno task serve
```

E envie mensagens por linha. Exemplo:

```bash
echo '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{}}' \
  | deno task serve
# {"jsonrpc":"2.0","id":1,"result":{"protocolVersion":"2024-11-05", ...}}
```

Configuração típica de cliente MCP:

```json
{
  "mcpServers": {
    "agent-kit": {
      "command": "deno",
      "args": ["run", "--allow-read", "/caminho/para/bin/server.ts"]
    }
  }
}
```

## Usando como biblioteca

```ts
import { McpServer, InMemoryStore, createMemoryTools } from "https://raw.githubusercontent.com/bkzoka/mcp-agent-kit/main/mod.ts";

const server = new McpServer({ name: "meu-servidor", version: "0.1.0" });
for (const tool of createMemoryTools(new InMemoryStore())) {
  server.registerTool(tool);
}

// plugue em qualquer transporte: basta chamar handle(message) e devolver a resposta
const resposta = await server.handle({
  jsonrpc: "2.0",
  id: 1,
  method: "tools/call",
  params: { name: "memory_set", arguments: { key: "cor", value: "azul" } },
});
```

> Importe de `./mod.ts` no repositório clonado ou de `jsr:@bkzoka/mcp-agent-kit` após a publicação. O workflow já está em `.github/workflows/publish.yml`: na primeira vez, rode `npx jsr publish` localmente e vincule o repositório nas configurações do pacote no jsr.io; depois, criar uma tag `v*` publica automaticamente.

Criar uma ferramenta nova é só um objeto:

```ts
server.registerTool({
  name: "upper",
  description: "Deixa o texto em maiúsculas.",
  inputSchema: {
    type: "object",
    properties: { text: { type: "string" } },
    required: ["text"],
    additionalProperties: false,
  },
  handler: (args) => ({ content: [{ type: "text", text: String(args.text).toUpperCase() }] }),
});
```

## Rodando

```bash
deno task check    # tipos
deno task test     # testes (protocolo + memória)
deno task demo     # sobe o servidor, envia 5 requisições e confere as respostas
```

## Estrutura
- `src/mcp/protocol.ts` — tipos JSON-RPC/MCP, códigos de erro, helpers e validação de `inputSchema`
- `src/mcp/server.ts` — `McpServer` (dispatch + `serveStdio`)
- `src/memory.ts` — `InMemoryStore` serializável
- `src/tools.ts` — ferramentas de memória e utilitários
- `bin/server.ts` — servidor pronto para stdio
- `tests/` — testes do protocolo e da memória

> Escopo: é um núcleo didático e funcional, não uma implementação completa do MCP (sem resources/prompts/sampling). O transporte, os tipos e o dispatch são compatíveis com o subconjunto de tools.

## Licença

MIT — veja [LICENSE](LICENSE).

---
Desenvolvido por [bkzoka](https://github.com/bkzoka) ☁️
