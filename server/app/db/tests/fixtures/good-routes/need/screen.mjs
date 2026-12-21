// Fixture route file (router tests only; never loaded by the server).
export const routes = [
  { method: "GET", path: "/api/screens/need", handler: () => ({ screen: "need" }) },
  { method: "GET", path: "/api/screens/:id", handler: ctx => ({ id: ctx.params.id }) },
  { method: "POST", path: "/api/actions/echo-thing", handler: async ctx => ({ got: await ctx.readJson() }) },
  { method: "GET", path: "/api/silent", handler: () => undefined },
  {
    method: "GET",
    path: "/api/boom",
    handler: () => {
      throw new Error("private detail of the failure");
    }
  },
  { method: "GET", path: "/api/refuse", handler: ctx => ctx.fail("refused", "a rule says no", "stage") },
  {
    method: "GET",
    path: "/api/count",
    handler: async ctx => {
      await ctx.db.query("select 1");
      return { ok: true };
    }
  }
];
