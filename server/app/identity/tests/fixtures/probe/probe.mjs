/* Test-only route file: stands for "an api part that calls the identity functions".
   Loaded only by the identity tests (their own roots), never by the real server. */

import { requirePerson, requireRole, resolvePerson } from "../../../index.mjs";

export const routes = [
  {
    method: "GET",
    path: "/api/screens/zz-identity-probe",
    handler: async (ctx) => {
      const me = await requirePerson(ctx);
      if (!me) return;
      return me;
    },
  },
  {
    method: "POST",
    path: "/api/actions/zz-partner-probe",
    handler: async (ctx) => {
      const me = await requireRole(ctx, "partner", "only a partner can edit a team");
      if (!me) return;
      return { ok: true, role: me.role };
    },
  },
  {
    method: "POST",
    path: "/api/actions/zz-member-probe",
    handler: async (ctx) => {
      const me = await requireRole(ctx, "member");
      if (!me) return;
      return { ok: true, role: me.role };
    },
  },
  {
    method: "GET",
    path: "/api/zz-identity/stream-person",
    handler: async (ctx) => ({ personId: await resolvePerson(ctx) }),
  },
];
