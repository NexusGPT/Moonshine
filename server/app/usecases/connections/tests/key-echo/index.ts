/* A test connector of kind crm (invented data only): its functions remember the key create() handed them, so a test can see
   which key reached them. Used by typed-key.test.ts only; never named in a settings file. */
export default function create({
  key = null,
  own = {},
  env = {}
}: {
  key?: string | null;
  own?: { [setting: string]: unknown };
  env?: { [name: string]: string | undefined };
} = {}) {
  const page = items => ({ items, next: null });
  return {
    label: "Key echo CRM (test)",
    connect: {
      test: async ({ key: given }: { key?: string } = {}) =>
        given === "wrong" ? { state: "failed", reason: "the key was refused" } : { state: "connected" }
    },
    listNeeds: async () => page([]),
    getNeed: async () => {
      throw Object.assign(new Error("not found"), { code: "not-found" });
    },
    listPeople: async () =>
      page([
        {
          id: "p-1",
          name: "Tobiah Quellmar",
          headline: null,
          email: null,
          location: null,
          skills: [],
          positions: [],
          history: []
        }
      ]),
    getPerson: async () => {
      throw Object.assign(new Error("not found"), { code: "not-found" });
    },
    listClients: async () => page([]),
    /* what this instance was made with: the key, its own settings and the environment */
    seen: () => ({ key, own: { ...own }, env: { ...env } })
  };
}
