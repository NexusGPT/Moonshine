// Fixture proof route file: a stream written straight to res, and a twin-only route.
export const routes = [
  {
    method: "GET",
    path: "/api/proof/stream",
    handler: ctx => {
      ctx.res.writeHead(200, { "content-type": "text/event-stream" });
      ctx.res.end("data: one\n\n");
    }
  },
  {
    method: "POST",
    path: "/api/test/reset",
    twin: true,
    handler: async ctx => ({ state: (await ctx.readJson()).state })
  }
];
