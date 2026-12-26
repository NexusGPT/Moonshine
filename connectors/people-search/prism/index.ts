/* The prism people-search connector (kind people-search: server/connectors/contracts/people-search.ts, guide
   docs/connectors/people-search.md). create({ settings, env, typedKey, key }) answers the connector object.

   search()      the service's "Start a search" (POST /searches) in mode fast, which answers in the same request (one still
                 running, as a retry with the same key can answer, is read again until done: POLL_MS, POLL_MAX_MS); the next page
                 is its "Get more results" (POST /searches/{id}/more) of the search of the page before. next is a cursor (the
                 contract's page text): that search's id, with ".<n>" after it when the n pages up to it were empty. The core
                 keeps it with its run, so nothing of a chain is kept here: a run goes on after a restart, and two runs of the
                 same criteria each go on with their own. A page number past 1 is refused. A short page is not the end (the
                 service checks every person against the requirements after its supplier answers), nor is one empty page; the
                 service names no end of a search, so EMPTY_END empty pages in a row are the end. max_results:
                 APP_PRISM_PAGE_SIZE (1 to PAGE_MAX), else PAGE, and never more than the run's size. The first page leaves out
                 whom the team already wrote to through the service (exclude_contacted), and
                 the run's exclude: the service's own ids only (any other id would refuse the whole search), the last
                 EXCLUDE_MAX; the service leaves out of each next page everyone of its chain and the first page's exclude.
                 include_email is always false: an e-mail is a person's contact detail and costs credits.
   getProfile()  the service's "refresh" (POST /people/{person_id}/refresh): it fetches a fresh profile and uses credits. An id
                 the service could not have given (not per_ and 24 hex characters) is not-found, with no call.
   searchCriteria()  the same pages, cursor, exclude and size for a need's criteria themselves (lib/query.ts criteriaBody): the filters go to the service's
                 requirements and preferences, with notSearched naming what the service has no field for and what is only asked
                 near (approximate). filtered and leftOutBy are what the service's checks left out of the page (its `removed`,
                 lib/query.ts leftOutOf). Every person the service returns is answered: none is paid for and then hidden.
   similar()     a fast search with like_person_ids: the one id given; any other shape of id is refused, with no call. The run's
                 exclude (the service's own ids, the last EXCLUDE_MAX) goes as exclude_person_ids and its place as
                 requirements.locations, so nobody the run would drop is paid for; never more people than the run's size.
   contact()     the service's contact lookup (POST /people/{person_id}/contact, fields email and phone): paid
                 as getProfile() is; what it did not find is null. The core asks it once a person, on a click, and keeps the answer.
   cost()        the service's credits: 1 a person a fast search returns (a search or a similar call: at most a page, the page
                 size), 1 a profile refreshed; the similar run's credit ceiling counts them.
   Every request that uses credits sends an Idempotency-Key: the run's own for a search or a similar call, the person's for a profile
   or a contact lookup (lookupKey), else a new UUID; a brief outage is sent once more with the same key
   (connectors/_lib/prism-client/call.ts). The error codes of the service become the contract's error words there, with the service's references.

   A key is all it needs: search, searchCriteria, getProfile, similar and contact are paid, and its Connect window says so.
   The Connect window's test reads the balance (GET /balance), which uses no credits: it is not behind the switch.
   The key: one typed on the Connections screen (the core's key store: read at each call when a database is given, else the
   one the registry hands as typedKey) wins over the
   server's setting: the file named by APP_PRISM_KEY_FILE (default ~/.app-secrets/prism.key, the key alone), else
   APP_PRISM_API_KEY, else MOONSHINE_KEY_PEOPLE_SEARCH_PRISM. It goes in the Authorization header only (Bearer): never in an
   answer, an error text or a log. A redirect is refused (connectors/_lib/prism-client/call.ts). The key's setting and the
   service's address are shared with the messaging connector "prism" (connectors/_lib/prism-client/config.ts).
   APP_PRISM_BASE: the service's address (default BASE); the tests point it at a stand-in on 127.0.0.1.

   Loaded without settings (the kind's contract tests: pnpm run test:connector people-search prism), it answers from its
   recorded replies (recorded/: invented data written by hand in the service's shape) and never calls out. The server
   always loads it with its settings, so it calls the service.

   What a raw record keeps: the contract's person only (lib/person.ts, an allow-list), with the picture address (https, on
   LinkedIn's image host or under this base's /photos/: lib/person.ts photoOf), the summary, the total years, the role
   descriptions and the search's own judgment (match score and reason, the requirements and preferences it checked) as the
   contract's fit; the e-mail, the intent band and the feedback are dropped before anything is answered or stored. */

import { refuseWhenOff } from "../../_lib/paid-switch.ts";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { typedNow } from "../../_lib/typed-now.ts";
import { isRecord, maybe, num, raw, str } from "../../_lib/outside.ts";
import { ConnectorError } from "../../../server/connectors/errors.ts";
import { keyFor } from "../../../server/connectors/keys.ts";
import { prismCall } from "../../_lib/prism-client/call.ts";
import { BASE, BASE_VAR, KEY_FILE_VAR, KEY_VAR, LOGO, REASONS, settingKey } from "../../_lib/prism-client/config.ts";
import { toPerson } from "./lib/person.ts";
import { bodyOf, criteriaBody, leftOutOf, langOf, placesOf, FIELD_MAX } from "./lib/query.ts";
import { replayFetch } from "./recorded/replay.ts";

export { BASE, BASE_VAR, KEY_FILE_VAR, KEY_VAR, settingKey };
export const PAGE_VAR = "APP_PRISM_PAGE_SIZE";
/** People a page when APP_PRISM_PAGE_SIZE names none: the service's own default (each person returned is charged). */
export const PAGE = 25;
/** The most people one page of the service returns (its max_results takes 1 to 100). */
export const PAGE_MAX = 100;
/** Whom every search leaves out (exclude_contacted). Not whom the team rejected (exclude_rejected): that is for one need, and the
    service would leave them out of the searches of every other need too. */
const LEAVES_OUT = "People your team already wrote to through Prism, for any need";
/** Empty pages in a row that end a search: the service never says a search has no more people. */
export const EMPTY_END = 2;
/** A fast search answers in the same request, at most about 90 seconds; the service lets the request run 120 seconds, so the
    connector waits a little longer than that and never gives up on a search the service still finishes and charges. */
export const SEARCH_TIMEOUT_MS = 125000;
/** A search the service answers as still running (202, as a retry with the same Idempotency-Key answers while the first
    request's search is not done) is read again (GET /searches/{id}, no credits) every POLL_MS, for at most POLL_MAX_MS:
    a search it charged is shown. */
export const POLL_MS = 1000;
export const POLL_MAX_MS = 90000;
/** The pattern of an id the service gives a person. */
export const PERSON_ID = /^per_[0-9a-f]{24}$/;
/** The most people one search may leave out by id (the service's exclude_person_ids takes at most 1000). */
export const EXCLUDE_MAX = 1000;
/** The longest place the service's requirements.locations takes (its most places is the 25 of every list: FIELD_MAX). */
const PLACE_MAX = 200;
/** An Idempotency-Key the service takes: printable ASCII, no space, 1 to 255 characters. */
const IDEM = /^[\x21-\x7e]{1,255}$/;
/** The service's credits (its prices): a person a fast search returns, and a profile refreshed. */
export const CREDITS = Object.freeze({ person: 1, refresh: 1 });
/** The Idempotency-Key of one person's profile or contact lookup: the same all day (UTC), so a "Try again" after a lost answer is
    answered by the lookup already paid, and a lookup on a later day is a new one.
    shortcut: a retry over midnight UTC is a new lookup, keep the key with the ask in the core if that ever costs. */
const lookupKey = (what: "profile" | "contact", id: string) => `${what}-${id}-${new Date().toISOString().slice(0, 10)}`;
/** The cursor of a next page: the id of the search before (a UUID), with ".<n>" when the n pages up to it were empty. */
const CURSOR = /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?:\.([1-9]))?$/i;

/** The run's own parts of one page (RUN_PARTS of the contract). */
export type SearchInput = import("../../../server/connectors/contracts/people-search.ts").SearchInput;
export type Given = import("../../../server/connectors/contracts/_shapes.ts").Given;
/** A search as the service answers it: its people and what its checks removed are read by lib/person.ts and lib/query.ts. */
const Search = z
  .object({
    id: str,
    status: str,
    results: maybe(z.array(z.unknown())),
    not_shown_people: maybe(z.array(z.unknown())),
    removed: raw
  })
  .catch({});
export type SearchRead = z.infer<typeof Search>;
const Refreshed = z.object({ person: raw }).catch({});
const Balance = z.object({ available_credits: z.number().min(0) });
/** What a refusal for credits names: the people the account can still pay for (a person costs CREDITS.person). */
const Details = z.object({ available: num }).catch({});
const Contact = z.object({ email: str, phone: str }).catch({});

export default async function create({ settings = null, env = process.env, db = null, typedKey = null }: Given = {}) {
  const recorded = settings == null;
  const base = String(env[BASE_VAR] || "").trim() || BASE;
  const fetch = recorded ? replayFetch(base) : undefined;
  const keyNow = async () =>
    recorded
      ? "recorded-replies"
      : keyFor({ typed: await typedNow({ db, typedKey, env }, "people-search", "prism"), env: settingKey(env) }).key;
  const pageSize = () => {
    const n = Number(env[PAGE_VAR]);
    return Number.isInteger(n) && n >= 1 && n <= PAGE_MAX ? n : PAGE;
  };
  /* idem: the caller's own Idempotency-Key of a paid ask (a run's page key, a similar call's key) when the service takes it (printable
     ASCII, 1 to 255 characters), else a new one */
  const call = async (
    method: string,
    route: string,
    body?: unknown,
    { key, timeoutMs, paid = true, idem }: { key?: string; timeoutMs?: number; paid?: boolean; idem?: string } = {}
  ) => {
    if (!recorded) refuseWhenOff(env, "APP_PRISM_LIVE");
    return prismCall({
      base,
      key: key ?? (await keyNow()),
      method,
      route,
      body,
      idem: paid ? (typeof idem === "string" && IDEM.test(idem) ? idem : randomUUID()) : undefined,
      fetch,
      ...(timeoutMs ? { timeoutMs } : {})
    });
  };
  /* a paid search of at most `max` people. Fewer credits than that and the service refuses it whole, charges nothing and names what is
     available: it is asked once more for as many, under its own key made of the page's, so the same page asked again is the same ask.
     shortcut: credits added or spent between two asks of one page change that key; keep the size as sent with the run if it ever costs */
  const searchFor = async (route: string, body: object, max: number, key?: string) => {
    const ask = (n: number, idem?: string) =>
      call("POST", route, { ...body, max_results: n }, { timeoutMs: SEARCH_TIMEOUT_MS, idem });
    try {
      return await ask(max, key);
    } catch (e) {
      const n = e instanceof ConnectorError && "details" in e ? Math.floor(Details.parse(e.details).available ?? 0) : 0;
      if (n < 1 || n >= max) throw e;
      return ask(n, key && `${key}-${n}`);
    }
  };
  /* a search still running is read again until it is done (bounded: POLL_MAX_MS); a failed one is thrown by the call. A reading
     that does not answer, or a search still running at the end, is busy: the search goes on at the service, and the same page asked
     again with the same key (a run's page key) is answered with that very search, never a second one. accepted: the service took the
     paid ask (it answered with the search's id), so the caller counts its price even if it is never read */
  const STILL = "the search is still running at the people search: its page is read again in a moment, and paid once";
  const finished = async (started: unknown): Promise<SearchRead> => {
    let r = Search.parse(started);
    try {
      for (
        const until = Date.now() + POLL_MAX_MS;
        r.status === "running" && r.id !== undefined && CURSOR.test(r.id) && Date.now() < until;
      ) {
        await new Promise(ok => setTimeout(ok, POLL_MS));
        r = Search.parse(await call("GET", `/searches/${r.id}`, undefined, { paid: false }));
      }
    } catch (e) {
      if (e instanceof ConnectorError && e.code === "unavailable" && !("failure" in e && e.failure))
        throw Object.assign(new ConnectorError("busy", STILL), {
          requestId: "requestId" in e ? e.requestId : undefined,
          accepted: true
        });
      throw e;
    }
    if (r.status === "running") throw Object.assign(new ConnectorError("busy", STILL), { accepted: true });
    return r;
  };
  /* a failed search is thrown by the call (connectors/_lib/prism-client/call.ts) */
  const peopleOf = (r: SearchRead) => {
    if (r.status !== "done")
      throw new ConnectorError(
        "unavailable",
        "the search is still running at the people search: try again in a moment"
      );
    if (!r.results) throw new ConnectorError("unavailable", "the people search answered without a list of people");
    const seen = new Set();
    const people: import("../../../server/connectors/contracts/people-search.ts").RawPerson[] = [];
    for (const row of [...r.results, ...(r.not_shown_people ?? [])]) {
      const p = toPerson(row, base);
      if (!p.id || seen.has(p.id)) continue;
      seen.add(p.id);
      people.push(p);
    }
    return people;
  };

  /* one page of a search of this body (r: the service's answer). Page 1 starts it and leaves out the run's exclude: the service's
     own ids only (any other id would refuse the whole search), the last EXCLUDE_MAX. A cursor (CURSOR) goes on from the search it
     names; a page number past 1 is refused. Never more people than the run's size. */
  async function pageOf(
    body: object,
    {
      page = 1,
      exclude,
      size,
      key,
      notShown
    }: Pick<
      import("../../../server/connectors/contracts/people-search.ts").CriteriaInput,
      "page" | "exclude" | "size" | "key" | "notShown"
    > = {}
  ) {
    const max = Math.min(pageSize(), size !== undefined && Number.isInteger(size) && size >= 1 ? size : PAGE_MAX);
    let started,
      empty = 0;
    if (typeof page === "string") {
      const c = CURSOR.exec(page);
      if (!c) throw new ConnectorError("invalid", "this page is not one this people search named");
      empty = Number(c[2] || 0);
      started = await searchFor(`/searches/${c[1]}/more`, {}, max, key);
    } else if (page > 1) {
      throw new ConnectorError(
        "invalid",
        `page ${page}: this people search goes on from the page the page before named, never from a number`
      );
    } else {
      const skip = (Array.isArray(exclude) ? exclude : [])
        .filter(x => typeof x === "string" && PERSON_ID.test(x))
        .slice(-EXCLUDE_MAX);
      started = await searchFor(
        "/searches",
        {
          ...body,
          mode: "fast",
          include_email: false,
          exclude_contacted: true,
          ...(notShown ? { include_not_shown: true } : {}),
          ...(skip.length ? { exclude_person_ids: skip } : {})
        },
        max,
        key
      );
    }
    const r = await finished(started);
    const people = peopleOf(r);
    empty = r.results?.length || r.not_shown_people?.length ? 0 : empty + 1;
    const id = r.id !== undefined && CURSOR.test(r.id) && empty < EMPTY_END ? r.id : null;
    return {
      r,
      out: { people, total: null, next: id && empty ? `${id}.${empty}` : id, ...(r.id ? { search: r.id } : {}) }
    };
  }

  const connector = {
    label: "Prism",
    logo: LOGO,
    preferred: [...REASONS, "Every person is checked against what you ask for before you see them."],
    alsoConnects: ["messaging"],
    /* the service reads a place as text: "London" is a place to it as "London, United Kingdom" is */
    typedPlaces: true,
    /* more of a search leaves out the people it returned; those its checks left out are found, and counted, again */
    recountsLeftOut: true,
    connect: {
      /* the card waits only while none of the keys keyNow reads is there: the server's setting counts (no request) */
      needsKey: async () => !(await keyNow()),
      async test({ key } = {}) {
        const k = (typeof key === "string" && key.trim()) || (await keyNow());
        if (!k) return { state: "failed", reason: `no key: type the key here, or set ${KEY_VAR} on the server` };
        try {
          await call("GET", "/balance", undefined, { key: k, paid: false });
          return { state: "connected" };
        } catch (e) {
          return { state: "failed", reason: e instanceof ConnectorError ? e.message : "the test could not be made" };
        }
      }
    },
    async search({ sections = {}, keywords, page = 1, exclude, size, key }) {
      return (await pageOf(bodyOf({ sections, keywords }), { page, exclude, size, key })).out;
    },
    /* the service's prices: a person a fast search returns, and a profile refreshed, 1 credit each; a search or a similar call
       answers one page, so it costs at most the page size (the run's credit ceiling counts that) */
    async cost({ action }) {
      if (!["search", "profile", "similar"].includes(action))
        throw new ConnectorError("invalid", "action is search, profile or similar");
      return { amount: action === "profile" ? CREDITS.refresh : pageSize() * CREDITS.person, unit: "credits" };
    },
    async searchCriteria({ criteria, page = 1, exclude, size, key, notShown }) {
      const { body, notSearched } = criteriaBody(criteria);
      const { r, out } = await pageOf(body, { page, exclude, size, key, notShown });
      return { ...out, notSearched, ...leftOutOf(r), asksNotShown: true, leavesOut: LEAVES_OUT };
    },
    async balance() {
      return { credits: Balance.parse(await call("GET", "/balance", undefined, { paid: false })).available_credits };
    },
    /* the verdict only: why a person does not fit is the agency's own words about them, and stays here */
    async feedback({ search, id, fits }) {
      if (!CURSOR.test(search) || !PERSON_ID.test(id)) throw new ConnectorError("not-found");
      await call(
        fits === null ? "DELETE" : "POST",
        `/searches/${search}/people/${id}/feedback`,
        fits === null ? undefined : { verdict: fits ? "accepted" : "rejected" },
        { paid: false }
      );
      return { ok: true };
    },
    async getProfile({ id }) {
      const pid = typeof id === "string" ? id.trim() : "";
      if (!pid) throw new ConnectorError("invalid", "an id is needed");
      if (!PERSON_ID.test(pid))
        throw new ConnectorError(
          "not-found",
          "no person with this id at the people search: its ids are per_ and 24 hex characters"
        );
      const r = Refreshed.parse(
        await call("POST", `/people/${pid}/refresh`, undefined, {
          timeoutMs: SEARCH_TIMEOUT_MS,
          idem: lookupKey("profile", pid)
        })
      );
      if (!isRecord(r.person)) throw new ConnectorError("not-found");
      return toPerson(r.person, base);
    },
    async similar({ id, exclude, size, place, languages, key }) {
      const pid = typeof id === "string" ? id.trim() : "";
      if (!PERSON_ID.test(pid))
        throw new ConnectorError(
          "invalid",
          "this people search finds people like one it found itself: its ids are per_ and 24 hex characters"
        );
      const skip = (Array.isArray(exclude) ? exclude : [])
        .filter(x => typeof x === "string" && PERSON_ID.test(x))
        .slice(-EXCLUDE_MAX);
      /* the places as written, any one of them; more than the service takes, or one too long, is refused, never dropped */
      const places = (Array.isArray(place) ? place : [])
        .filter(x => typeof x === "string" && x.trim())
        .map(x => x.trim());
      if (places.length > FIELD_MAX)
        throw new ConnectorError(
          "invalid",
          `this people search takes at most ${FIELD_MAX} places a search: narrow the places to ${FIELD_MAX} or fewer`
        );
      if (places.some(x => x.length > PLACE_MAX))
        throw new ConnectorError("invalid", `a place of this people search is at most ${PLACE_MAX} characters`);
      /* one language is a requirement, so the service filters before it charges; several are any one of them, and the service asks
         for every language it is given: they are not asked, and the run checks each person (as searchCriteria, lib/query.ts) */
      const langs = [
        ...new Set(
          (Array.isArray(languages) ? languages : [])
            .filter(x => typeof x === "string" && x.trim())
            .map(x => langOf(x.trim()))
        )
      ];
      const req = {
        ...(places.length ? { locations: placesOf(places).map(x => x.send) } : {}),
        ...(langs.length === 1 ? { languages: [{ language: langs[0] }] } : {})
      };
      const where = Object.keys(req).length ? { requirements: req } : {};
      const r = await searchFor(
        "/searches",
        {
          query: "Find people with a profile like the people given.",
          like_person_ids: [pid],
          mode: "fast",
          include_email: false,
          exclude_contacted: true,
          ...(skip.length ? { exclude_person_ids: skip } : {}),
          ...where
        },
        Math.min(pageSize(), size !== undefined && Number.isInteger(size) && size >= 1 ? size : PAGE_MAX),
        key
      );
      return { people: peopleOf(await finished(r)) };
    },
    /* a found person's e-mail and phone: the service's contact lookup (POST /people/{person_id}/contact), paid;
       an id the service could not have given is not-found, with no call. What it did not find is null. */
    async contact({ id }) {
      const pid = typeof id === "string" ? id.trim() : "";
      if (!PERSON_ID.test(pid))
        throw new ConnectorError(
          "not-found",
          "no person with this id at the people search: its ids are per_ and 24 hex characters"
        );
      const r = Contact.parse(
        await call(
          "POST",
          `/people/${pid}/contact`,
          { fields: ["email", "phone"] },
          { idem: lookupKey("contact", pid) }
        )
      );
      return { email: r.email?.trim() || null, phone: r.phone?.trim() || null };
    }
  } satisfies import("../../../server/connectors/contracts/people-search.ts").PeopleSearchConnector;
  return connector;
}
