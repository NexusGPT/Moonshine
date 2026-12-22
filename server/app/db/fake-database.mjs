/* A database for a test that needs none: each statement answers the rows the test gives, inside a transaction too. */

/**
 * @param {(text: string, params: unknown[]) => object[] | Promise<object[]>} [rowsOf] the rows of a statement; none when left out
 * @returns {import("./database.mjs").Database}
 */
export function fakeDatabase(rowsOf = () => []) {
  /**
   * @template R
   * @overload
   * @param {string} text
   * @param {unknown[]} [params]
   * @returns {Promise<import("./database.mjs").Rows<R>>}
   */
  /** @param {string} text @param {unknown[]} [params] @returns {Promise<import("./database.mjs").Rows<object>>} */
  async function query(text, params = []) {
    const rows = await rowsOf(text, params);
    return { rows, rowCount: rows.length };
  }
  return { configured: true, query, transaction: fn => fn({ query }), close: async () => {} };
}
