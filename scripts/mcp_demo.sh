#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

out=$(printf '%s\n' \
  '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{}}' \
  '{"jsonrpc":"2.0","id":2,"method":"tools/list"}' \
  '{"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"memory_set","arguments":{"key":"cor","value":"azul","tags":["preferencia"]}}}' \
  '{"jsonrpc":"2.0","id":4,"method":"tools/call","params":{"name":"memory_get","arguments":{"key":"cor"}}}' \
  '{"jsonrpc":"2.0","id":5,"method":"tools/call","params":{"name":"add","arguments":{"a":2,"b":3}}}' \
  | deno run --allow-read bin/server.ts)

lines=$(printf '%s\n' "$out" | wc -l | tr -d ' ')
if [[ "$lines" != "5" ]]; then
  echo "FAIL: esperava 5 respostas, veio $lines"
  echo "$out"
  exit 1
fi
echo "ok   5 respostas JSON-RPC"

check() {
  local needle="$1" label="$2"
  if echo "$out" | grep -q "$needle"; then
    echo "ok   $label"
  else
    echo "FAIL: $label (esperava '$needle')"
    echo "$out"
    exit 1
  fi
}

check '"protocolVersion":"2024-11-05"' "initialize negociou o protocolo"
check '"name":"memory_set"' "tools/list inclui memory_set"
check 'azul' "memory_set seguido de memory_get"
check 'result.*5' "add(2, 3) = 5"

echo "mcp OK"
