/* A test connector of kind crm (invented data only): its functions remember the key create() handed them, so a test can see
   which key reached them. Used by typed-key.test.mjs only; never named in a settings file. */
/** @param {{ key?: string | null, own?: { [setting: string]: unknown } }} [given] */
export default function create({ key = null, own = {} } = {}) {
  const page = items => ({ items, next: null });
  return {
    label: "Key echo CRM (test)",
    connect: {
      test: async (/** @type {{ key?: string }} */ { key: given } = {}) =>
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
    /* what this instance was made with: the key and its own settings */
    seen: () => ({ key, own: { ...own } })
  };
}
