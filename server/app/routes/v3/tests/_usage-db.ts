/* An in-memory app_state: an insert appends the record of $2 to the document of $1 (the route's one write); a select by key reads one document. */
export function usageDb(seed = {}, { failWrites = false, failAll = false } = {}) {
  const table = new Map(Object.entries(seed).map(([k, v]) => [k, JSON.parse(JSON.stringify(v))]));
  const statements: string[] = [];
  return {
    table,
    statements,
    async query(sql, params = []) {
      const s = sql.replace(/\s+/g, " ").trim().toLowerCase();
      this.statements.push(s);
      if (failAll) throw new Error("invented storage failure");
      if (s.startsWith("insert into app_state")) {
        if (failWrites) throw new Error("invented storage failure");
        const doc = table.get(params[0]) || { records: [] };
        doc.records = [...(doc.records || []), JSON.parse(params[1])];
        table.set(params[0], doc);
        return { rows: [], rowCount: 1 };
      }
      if (s.startsWith("select value from app_state where key = $1"))
        return { rows: table.has(params[0]) ? [{ value: table.get(params[0]) }] : [], rowCount: 1 };
      throw new Error("unexpected statement: " + s);
    }
  };
}
