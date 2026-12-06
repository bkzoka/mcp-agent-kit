import { InMemoryStore } from "../src/memory.ts";

function assert(condition: unknown, message: string): void {
  if (!condition) throw new Error(`falhou: ${message}`);
}

Deno.test("set/get/delete", () => {
  const store = new InMemoryStore();
  const entry = store.set("cor", "azul", ["preferencia"]);
  assert(entry.value === "azul", "valor guardado");
  assert(entry.tags[0] === "preferencia", "tag guardada");
  assert(store.get("cor")?.value === "azul", "recupera");
  assert(store.delete("cor"), "remove");
  assert(store.get("cor") === undefined, "some após remover");
  assert(!store.delete("cor"), "segunda remoção retorna false");
});

Deno.test("list ordena por chave", () => {
  const store = new InMemoryStore();
  store.set("c", "3");
  store.set("a", "1");
  store.set("b", "2");
  assert(store.list().map((e) => e.key).join("") === "abc", "ordem alfabética");
});

Deno.test("search por chave, valor e tag", () => {
  const store = new InMemoryStore();
  store.set("linguagem", "TypeScript", ["dev"]);
  store.set("cidade", "Recife", ["geo"]);
  assert(store.search("type").length === 1, "acha por valor (case-insensitive)");
  assert(store.search("GEO").length === 1, "acha por tag");
  assert(store.search("cidade").length === 1, "acha por chave");
  assert(store.search("xyz").length === 0, "nada quando não bate");
});

Deno.test("round-trip JSON", () => {
  const store = new InMemoryStore();
  store.set("a", "1", ["x"]);
  store.set("b", "2");
  const restored = InMemoryStore.fromJSON(store.toJSON());
  assert(restored.toJSON().length === 2, "duas entradas");
  assert(restored.get("a")?.tags[0] === "x", "mantém tags");
});

Deno.test("clear esvazia", () => {
  const store = new InMemoryStore();
  store.set("a", "1");
  store.clear();
  assert(store.list().length === 0, "vazio");
});
