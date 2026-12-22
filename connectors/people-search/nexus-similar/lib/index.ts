/* Each successful call costs one credit of the firm's account.

   createLinkdapi({ toolId, credentialId, execute }) -> { resolve, similar, enrich, search }
     resolve(address)  Get_URN { username: <handle of the LinkedIn profile address> }  -> { entityId: data.urn }
     similar(urn)      Similar { urn }        -> { people: [{ entityId: urn, handle: publicIdentifier, firstName, lastName, headline }] }
     enrich(urn)       Get_Full_Profile { urn } -> data, with `entityId` = urn and `handle` = the publicIdentifier the similar call gave
                       for this urn (else the record's own publicIdentifier or username). The picture fields are removed here.
   The tool answer is { success, toolId, action, result }; executeFirmTool returns `result` = the vendor's { success, statusCode,
   message, errors, data }. A failure throws a LinkdapiError (classify.ts): code "payment", "busy" or "error"; nothing of the person.
     search(input)     Search_People { keyword?, industries?, functions?, seniorities?, companySizes?, companyTypes?, locations?,
                       languages?, start } -> { people: [{ urn, publicIdentifier, firstName, lastName, headline, location }], total }
                       (the people-search connector's search(), index.mjs inputOfSearch)
   An address with no LinkedIn handle throws "error" before any call (no credit). `execute` is the tool call, given by the
   caller: the firm-tool function (the similar route), the connector's own call (tool-call.ts), its recorded replies
   (recorded.ts) or a fake in the tests. */

import { isRecord, records } from "../../../_lib/outside.ts";
import { LinkdapiError, codeOfThrow, codeOfResult } from "./classify.ts";

/** The tool call. */
export type Execute = (ask: {
  toolId: string;
  action: string;
  input: Record<string, unknown>;
  credentialId: string;
}) => Promise<unknown>;

const LOG = "[app:linkdapi]";
export const ACTIONS = Object.freeze({
  resolve: "Get_URN",
  similar: "Similar",
  enrich: "Get_Full_Profile",
  search: "Search_People"
});
export const PICTURE_FIELDS = Object.freeze([
  "profilePicture",
  "profilePictures",
  "profilePictureURL",
  "backgroundImage",
  "backgroundImages"
]);

const text = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);

/** The handle of a LinkedIn profile address ("https://www.linkedin.com/in/<handle>/", with or without scheme or "www."), or null. */
export function handleOf(address: unknown) {
  const a = text(address);
  if (!a) return null;
  const m = /^(?:https?:\/\/)?(?:[a-z]{2,3}\.)?linkedin\.com\/in\/([^\s/?#]+)\/?(?:[?#]\S*)?$/i.exec(a);
  if (!m) return null;
  let h;
  try {
    h = decodeURIComponent(m[1]);
  } catch {
    return null;
  }
  return /^[\p{L}\p{N}_.%-]{1,100}$/u.test(h) ? h : null;
}

const withoutPictures = (rec: Record<string, unknown>) => {
  const out = { ...rec };
  for (const k of PICTURE_FIELDS) delete out[k];
  return out;
};

export function createLinkdapi({
  toolId,
  credentialId,
  execute
}: {
  toolId: string;
  credentialId: string;
  execute: Execute;
}) {
  if (typeof execute !== "function") throw new TypeError("createLinkdapi: execute (the tool call) is required");
  const handles: Map<string, string> = new Map(); /* urn -> publicIdentifier, from the similar calls of this run */

  async function call(kind: keyof typeof ACTIONS, input: Record<string, unknown>) {
    const action = ACTIONS[kind];
    let result;
    try {
      result = await execute({ toolId, action, input, credentialId });
    } catch (err) {
      const { code, status } = codeOfThrow(err);
      console.error(`${LOG} ${action} code=${code} status=${status ?? "none"}`);
      throw new LinkdapiError(code, action, status);
    }
    const no = codeOfResult(result);
    if (no) {
      console.error(`${LOG} ${action} code=${no.code} status=${no.status ?? "none"}`);
      throw new LinkdapiError(no.code, action, no.status);
    }
    return isRecord(result) ? result.data : undefined;
  }
  const bad = (kind: keyof typeof ACTIONS) => {
    console.error(`${LOG} ${ACTIONS[kind]} code=error status=shape`);
    return new LinkdapiError("error", ACTIONS[kind]);
  };

  return {
    async resolve(address: string) {
      const username = handleOf(address);
      if (!username) {
        console.error(`${LOG} ${ACTIONS.resolve} code=error status=no-handle`);
        throw new LinkdapiError("error", ACTIONS.resolve);
      }
      const data = await call("resolve", { username });
      const urn = text(isRecord(data) ? data.urn : null);
      if (!urn) throw bad("resolve");
      return { entityId: urn };
    },
    async similar(urn: string) {
      const data = await call("similar", { urn });
      if (!Array.isArray(data)) throw bad("similar");
      const people: {
        entityId: string;
        handle: string | null;
        firstName: string | null;
        lastName: string | null;
        headline: string | null;
      }[] = [];
      for (const p of records(data)) {
        const id = text(p.urn);
        if (!id) continue;
        const handle = text(p.publicIdentifier);
        if (handle) handles.set(id, handle);
        people.push({
          entityId: id,
          handle,
          firstName: text(p.firstName),
          lastName: text(p.lastName),
          headline: text(p.headline)
        });
      }
      return { people };
    },
    async enrich(urn: string): Promise<Record<string, unknown> & { entityId: string; handle: string | null }> {
      const data = await call("enrich", { urn });
      if (!isRecord(data)) throw bad("enrich");
      const handle = handles.get(urn) ?? text(data.publicIdentifier) ?? text(data.username);
      return { ...withoutPictures(data), entityId: urn, handle };
    },
    async search(input: Record<string, unknown>) {
      const data = await call("search", input);
      if (!isRecord(data) || !Array.isArray(data.people)) throw bad("search");
      const people: {
        urn: string;
        publicIdentifier: string | null;
        firstName: string | null;
        lastName: string | null;
        headline: string | null;
        location: string | null;
      }[] = [];
      for (const p of records(data.people)) {
        const id = text(p.urn);
        if (!id) continue;
        const handle = text(p.publicIdentifier);
        if (handle) handles.set(id, handle);
        people.push({
          urn: id,
          publicIdentifier: handle,
          firstName: text(p.firstName),
          lastName: text(p.lastName),
          headline: text(p.headline),
          location: text(p.location)
        });
      }
      return {
        people,
        total: typeof data.total === "number" && Number.isInteger(data.total) && data.total >= 0 ? data.total : null
      };
    }
  };
}
