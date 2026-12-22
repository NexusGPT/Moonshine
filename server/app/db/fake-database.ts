/* A database for a test that needs none: each statement answers the rows the test gives, inside a transaction too. */

/** @param rowsOf the rows of a statement; none when left out */
export function fakeDatabase(
  rowsOf: (text: string, params: unknown[]) => object[] | Promise<object[]> = () => []
): import("./database.ts").Database {
  function query<R>(text: string, params?: unknown[]): Promise<import("./database.ts").Rows<R>>;
  async function query(text: string, params: unknown[] = []): Promise<import("./database.ts").Rows<object>> {
    const rows = await rowsOf(text, params);
    return { rows, rowCount: rows.length };
  }
  return { configured: true, query, transaction: fn => fn({ query }), close: async () => {} };
}
