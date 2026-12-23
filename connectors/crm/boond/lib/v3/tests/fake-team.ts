/* EVERY value is invented
   (names, emails, ids). No network. `calls` records { action, input }; `fail` makes the next call answer that value. */

export const TEAM_EMAIL_DOMAIN = "example.invalid";

/** A relationship of a resource row. */
export type Link = { data: { id: string; type: string } | null };
/** The relationships of a resource row; a row may hold no mainManager at all. */
export type Relationships = { mainManager?: Link; hrManager: Link; agency: Link; pole: Link };

const relationshipsOf = (manager: string | null): Relationships => ({
  mainManager: { data: manager === null ? null : { id: manager, type: "resource" } },
  hrManager: { data: null },
  agency: { data: { id: "1", type: "agency" } },
  pole: { data: null }
});

/** One resource row of the shape; `manager` is a CRM id or null (no mainManager relationship data). */
export const teamRow = (id, firstName, lastName, typeOf, manager, extra = {}) => ({
  id,
  type: "resource",
  attributes: {
    firstName,
    lastName,
    typeOf,
    state: 1,
    civility: 0,
    title: "",
    creationDate: "2025-01-01T09:00:00+0100",
    updateDate: "2026-11-01T09:00:00+0100",
    email1: `${firstName}.${lastName}@${TEAM_EMAIL_DOMAIN}`.toLowerCase(),
    email2: "",
    email3: "",
    phone1: "+00 000 000 0009",
    phone2: "",
    ...extra
  },
  relationships: relationshipsOf(manager)
});

/** 120 invented members (type 2, three pages of 50), 4 senior members (type 8) and 2 directors (type 3).
    Who is under whom: directors D1, D2 have no manager; seniors S1, S2 under D1, S3 under D2, S4 under S1;
    member i is under S1 (i % 4 = 0), S2 (1), S3 (2), D2 (3), except B5 who has no manager and nobody under him
    and B6 whose relationship is missing altogether. */
export function teamFixtures() {
  const directors = [teamRow("D1", "Ilse", "Aardewerk", 3, null), teamRow("D2", "Pim", "Zeegers", 3, null)];
  const seniors = [
    teamRow("S1", "Noor", "Brink", 8, "D1"),
    teamRow("S2", "Joost", "Claes", 8, "D1"),
    teamRow("S3", "Lien", "Dewulf", 8, "D2"),
    teamRow("S4", "Bart", "Eelen", 8, "S1")
  ];
  const leads = ["S1", "S2", "S3", "D2"];
  const members = Array.from({ length: 120 }, (_, i) =>
    teamRow(`B${i}`, `Memberfirst${i}`, `Memberlast${i}`, 2, leads[i % 4])
  );
  members[5] = teamRow("B5", "Solo", "Alleen", 2, null);
  delete members[6].relationships.mainManager;
  return { 2: members, 8: seniors, 3: directors };
}

export function startFakeTeam(byType: { [type: string]: ReturnType<typeof teamRow>[] } = teamFixtures()) {
  const calls: { action: string; input: { resourceTypes?: number; maxResults?: number; page?: number } }[] = [];
  const state: { fail: Error | { errors: { status: string; title?: string; detail?: string }[] } | null } = {
    fail: null
  };
  async function execute(action, input: { resourceTypes?: number; maxResults?: number; page?: number } = {}) {
    calls.push({ action, input: structuredClone(input) });
    if (state.fail !== null) {
      const f = state.fail;
      state.fail = null;
      if (f instanceof Error) throw f;
      return f;
    }
    if (action !== "searchResources") return { errors: [{ status: "400", title: "unknown action" }] };
    const rows = byType[String(input.resourceTypes)] ?? [];
    const size = Number(input.maxResults) || 30;
    const page = Number(input.page) || 1;
    return {
      meta: { totals: { rows: rows.length } },
      data: rows.slice((page - 1) * size, page * size),
      included: [{ id: "1", type: "agency", attributes: { name: "Invented Agency" } }]
    };
  }
  return { execute, calls, state };
}
