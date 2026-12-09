// Fixture: a good file beside bad ones still loads.
export const routes = [{ method: "GET", path: "/api/screens/:id", handler: (ctx) => ({ id: ctx.params.id }) }];
