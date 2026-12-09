/* Test-only route file (loaded only by doors.test.mjs through its own root): answers who the identity part says
   is calling, with no database read. */

import { resolveCaller } from "../../../index.mjs";

export const routes = [
  {
    method: "GET",
    path: "/api/screens/zz-whoami",
    handler: async (ctx) => {
      const c = await resolveCaller(ctx);
      if (!c.userId && !c.probeMemberId) return ctx.fail("unauthenticated", "no identity");
      return { userId: c.userId, probeMemberId: c.probeMemberId, via: c.via };
    },
  },
];
