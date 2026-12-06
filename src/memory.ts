export interface MemoryEntry {
  key: string;
  value: string;
  tags: string[];
  updatedAt: string;
}

/**
 * Armazenamento de memória simples, sem dependências e serializável em JSON.
 * Serve para agentes MCP guardarem fatos entre chamadas de ferramenta.
 */
export class InMemoryStore {
  #entries = new Map<string, MemoryEntry>();

  set(key: string, value: string, tags: string[] = []): MemoryEntry {
    const entry: MemoryEntry = {
      key,
      value,
      tags: [...tags],
      updatedAt: new Date().toISOString(),
    };
    this.#entries.set(key, entry);
    return entry;
  }

  get(key: string): MemoryEntry | undefined {
    return this.#entries.get(key);
  }

  delete(key: string): boolean {
    return this.#entries.delete(key);
  }

  list(): MemoryEntry[] {
    return [...this.#entries.values()].sort((a, b) => a.key.localeCompare(b.key));
  }

  /** Busca case-insensitive por chave, valor ou tag. */
  search(query: string): MemoryEntry[] {
    const needle = query.toLowerCase();
    return this.list().filter((entry) =>
      entry.key.toLowerCase().includes(needle) ||
      entry.value.toLowerCase().includes(needle) ||
      entry.tags.some((tag) => tag.toLowerCase().includes(needle))
    );
  }

  clear(): void {
    this.#entries.clear();
  }

  toJSON(): MemoryEntry[] {
    return this.list();
  }

  static fromJSON(entries: readonly MemoryEntry[]): InMemoryStore {
    const store = new InMemoryStore();
    for (const entry of entries) {
      store.#entries.set(entry.key, {
        key: entry.key,
        value: entry.value,
        tags: [...entry.tags],
        updatedAt: entry.updatedAt,
      });
    }
    return store;
  }
}
