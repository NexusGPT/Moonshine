/* The people a new need is calibrated on. Signed in: the best matches of the CRM copy, those with a CV first; in the sample its own people. */
import type { App } from "../../../../src/screen-types.ts";
import type { NewNeedSearch } from "../../../../src/screen-types-answers.ts";
import { byScore, profileOf, rolesOf, span, type word, words } from "../calib/person.ts";
import type { Profile } from "../calib/types.ts";
import { O01ME } from "../data.ts";
import { crmClients } from "./copy.ts";
import { S, draw, real } from "./state.ts";

type Label = Parameters<typeof word>[0];
type Line = {
  id: string;
  short?: string;
  name?: string;
  title?: string;
  city?: string;
  country?: string;
  hasCv?: boolean;
  experience?: { label?: string } | null;
  skills?: Label[];
  languages?: Label[];
};
type Detail = Omit<Line, "id"> & {
  summary?: string;
  diplomas?: Label | Label[];
  languageLevels?: Label[];
  positions?: Parameters<typeof rolesOf>[0];
};
type Cv = {
  experiences?: { role?: string; org?: string; start?: string | number; end?: string | number }[];
  degrees?: { title?: string; school?: string; year?: string | number }[];
};
type Answer = {
  available?: boolean;
  reason?: string;
  building?: boolean;
  retryAfterMs?: number;
  people?: Line[];
  person?: Detail;
  records?: Cv[];
};
type Asked = {
  title: string;
  text: string;
  spec: NewNeedSearch | null;
  date: string;
  companyId: string | null;
  managerId: string | null;
  withCv: boolean;
  limit: number;
};

async function ask(route: string, body?: Asked): Promise<Answer> {
  try {
    const r = await fetch(`/api/v3/copy${route}`, {
        credentials: "same-origin",
        ...(body ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : {})
      }),
      a = await r.json().catch(() => null);
    if (!r.ok) return { available: false, reason: a?.reason ?? a?.error?.message };
    return a ?? {};
  } catch {
    return { available: false };
  }
}
/** at most 30 people, waiting while the search of the copy is prepared; `on` ends the wait when the need changed */
async function match(body: Asked, on: () => boolean): Promise<Line[] | string> {
  for (let tries = 0; tries < 30; tries++) {
    const a = await ask("/match", body);
    if (!on()) return "";
    if (a.available !== true) return a.reason || "The search of your database did not answer";
    if (!a.building) return (a.people ?? []).filter(p => p?.id).slice(0, 30);
    await new Promise(go => setTimeout(go, Math.max(100, Math.min(15000, Number(a.retryAfterMs) || 1000))));
    if (!on()) return "";
  }
  return "The search of your database is still being prepared. Try again in a minute.";
}

function profile(l: Line, d: Detail | undefined, cv: Cv | undefined): Profile {
  const diplomas = words(Array.isArray(d?.diplomas) ? d.diplomas : [d?.diplomas]),
    held = rolesOf(d?.positions),
    years = (d?.experience ?? l.experience)?.label ?? "";
  return {
    id: String(l.id),
    name: d?.short || d?.name || l.short || l.name || "",
    title: d?.title || l.title || "",
    place: [d?.city || l.city, d?.country || l.country].filter(Boolean).join(", "),
    years: /not stated/i.test(years) ? "" : years,
    about: (d?.summary ?? "").trim(),
    roles: held.length
      ? held
      : (cv?.experiences ?? [])
          .map(x => ({ t: x.role ?? "", c: x.org ?? "", y: span(x.start, x.end) }))
          .filter(x => x.t || x.c)
          .slice(0, 3),
    edu: (diplomas.length
      ? diplomas
      : (cv?.degrees ?? []).map(g => [g.title, g.school, g.year].filter(Boolean).join(", ")).filter(Boolean)
    ).slice(0, 2),
    langs: words(d?.languageLevels?.length ? d.languageLevels : (d?.languages ?? l.languages)),
    skills: words(d?.skills ?? l.skills),
    scores: {},
    unread: true
  };
}

export const M: { busy: boolean; err: string; people: Profile[]; noCv: boolean } = {
  busy: false,
  err: "",
  people: [],
  noCv: false
};
let key = "";
const keyNow = () => JSON.stringify([S.title.trim(), S.jd.trim(), S.srch, S.client]);
/** the people for the need as it is now are not here yet, whether they were asked for already or not */
export const finding = () => M.busy || (real() && key !== keyNow());
/** the people for the need as it is now; nothing is asked twice, an answer for the need of before is dropped */
export async function findPeople(again = false) {
  const now = keyNow();
  if (!real() || (!again && key === now)) return;
  key = now;
  const on = () => key === now;
  Object.assign(M, { busy: true, err: "", people: [], noCv: false });
  const id = crmClients.list.find(c => c.name === S.client)?.id;
  const body = {
    title: S.title.trim(),
    text: S.jd.trim(),
    spec: S.srch,
    date: new Date().toISOString().slice(0, 10),
    companyId: id ?? null,
    managerId: O01ME?.id == null ? null : String(O01ME.id),
    withCv: true,
    limit: 30
  };
  let list = await match(body, on),
    noCv = false;
  if (!on()) return;
  if (!list.length) {
    /* nobody with a CV: the choices start with people without one, and a line says so */
    list = await match({ ...body, withCv: false }, on);
    noCv = true;
  }
  if (!on()) return;
  if (typeof list === "string") {
    Object.assign(M, { busy: false, err: list });
    return draw();
  }
  const people = await Promise.all(
    list.map(async l => {
      const id = encodeURIComponent(l.id),
        [d, cv] = await Promise.all([ask(`/person?id=${id}`), ask(`/person/cv?person=${id}`)]);
      return profile(
        l,
        d.available === false ? undefined : d.person,
        cv.available === false ? undefined : cv.records?.[0]
      );
    })
  );
  if (!on()) return;
  Object.assign(M, { busy: false, people, noCv: noCv && people.length > 0 });
  draw();
}
export const people = (K: App) => (real() ? M.people : byScore(K, K.P).map(p => profileOf(K, p)));
