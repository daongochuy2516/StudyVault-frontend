// Client Supabase giả cho test của src/api (chỉ test import file này).
// rpc(fn, args) và from(table).select(...).eq(...)... đều ghi lại lời gọi rồi hỏi `handlers`.

export interface FakeQuery {
  table: string;
  ops: [string, ...unknown[]][];
}

export interface FakeResult {
  data?: unknown;
  error?: { code?: string; message?: string; details?: string | null } | null;
  count?: number | null;
}

export interface FakeHandlers {
  rpc?: (fn: string, args: Record<string, unknown>) => FakeResult | Promise<FakeResult>;
  from?: (q: FakeQuery) => FakeResult | Promise<FakeResult>;
}

export function createFakeDb(handlers: FakeHandlers) {
  const rpcCalls: { fn: string; args: Record<string, unknown> }[] = [];
  const queries: FakeQuery[] = [];
  const normalize = (r: FakeResult) => ({
    data: r.data ?? null,
    error: r.error ?? null,
    count: r.count ?? null,
  });
  const client = {
    async rpc(fn: string, args: Record<string, unknown>) {
      rpcCalls.push({ fn, args });
      return normalize((await handlers.rpc?.(fn, args)) ?? {});
    },
    from(table: string) {
      const q: FakeQuery = { table, ops: [] };
      queries.push(q);
      const builder: Record<string | symbol, unknown> = new Proxy(
        {},
        {
          get(_target, prop) {
            if (prop === 'then') {
              return (resolve: (v: unknown) => unknown, reject: (e: unknown) => unknown) =>
                Promise.resolve(handlers.from?.(q) ?? {})
                  .then(normalize)
                  .then(resolve, reject);
            }
            return (...args: unknown[]) => {
              q.ops.push([String(prop), ...args]);
              return builder;
            };
          },
        },
      );
      return builder;
    },
  };
  return { client, rpcCalls, queries };
}
