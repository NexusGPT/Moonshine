/* "Create the need": one more need with its criteria and weights, its brief, its first search and that search's schedule. */
import type { Need, Needs, Search } from "../../../../src/screen-types.ts";
import { newOwner } from "../need-owner.ts";
import { O01X } from "../data.ts";
import { O01NEEDMADE, O01NEEDTPL } from "../screen-need.ts";
import { readOf } from "../search/sentence.ts";
import { askedFields, bodyOf } from "./counts.ts";
import { closing, schedule, scheduleSaid } from "./schedule.ts";
import { fieldsOf } from "./search.ts";
import { S, clientOf, draftAt, keepMade, real, request } from "./state.ts";

export function create(): Need {
  const X = O01X,
    client = S.pool ? undefined : clientOf(X, S.client),
    i = X.needs.length,
    n = O01NEEDTPL.blank(X);
  Object.assign(n, {
    need: S.title.trim() || "New need",
    client: S.pool ? "No client" : S.client || "No client",
    clientTeam: S.pool ? "" : S.team || "",
    closes: real() || (S.rep && S.until === "close") ? closing() : "",
    state: "running",
    own: newOwner(X),
    team: X.needs.find(Boolean)?.team || "",
    mine: true,
    i,
    g: client ? client.needs[0].g : Math.max(-1, ...X.needs.map(x => x?.g || 0)) + 1,
    domain: client?.domain || "",
    tone: client ? client.tone : "soft",
    col: client ? client.needs[0].col : "#aab2bd",
    people: []
  });
  brief(X, n);
  O01NEEDMADE.add(n);
  X.needs.push(n);
  X.ui.open = i;
  X.open = n;
  X.save("needs");
  X.save("ui");
  firstSearch(X, n);
  criteria(X, n);
  S.created = true;
  keepMade();
  return n;
}

function brief(X: Needs, n: Need) {
  const { pick } = S,
    answered = S.followUps.filter(q => q.answer.trim());
  /* the sample's needs share one model: this one has criteria of its own */
  if (!real() && S.ac.length) n.critMade = true;
  if (answered.length) n.briefAnswers = answered;
  if (S.calls.length) n.callQuestions = S.calls.map(c => (c.callMust ? `Must-have · ${c.name}` : c.name));
  if (S.jd.trim()) Object.assign(n, { jobText: S.jd.trim(), started: true });
  if (pick?.reviews?.length) {
    n.reviews = pick.reviews;
    if (pick.applied) n.reviewApplied = pick.applied;
  }
  const picks = pick?.skipped ? [] : (pick?.list ?? []).filter(e => e.k !== "cannot");
  if (picks.length)
    n.calib = {
      picks: picks.map(({ a, b, k }) => ({ a, b, k })),
      w0: Object.fromEntries(
        S.ac.filter(c => !c.must && pick?.w0?.[c.id] != null).map(c => [c.name, pick?.w0?.[c.id] ?? 0])
      ),
      at: new Date().toISOString()
    };
  if (S.boId) Object.assign(n, { boId: S.boId, place: S.place || null });
  else if (!real() && !S.pool && request(X)) n.boId = `sample-request-${S.req}`;
}

function firstSearch(X: Needs, n: Need) {
  const read = S.srch ? readOf(X, S.jd.trim() || S.title.trim(), { fields: fieldsOf(S.srch) }, "write") : null;
  /* the need's own search criteria take the same fields, so its page counts them */
  if (read)
    for (const g of X.groupsOf(n)) {
      const v = read.fields[g.id];
      if (!v) continue;
      g.inc = [...v.inc];
      g.exc = [...(v.exc || [])];
      /* no top: the end of the field's scale, as the field itself keeps it */
      g.range = v.range ? [v.range[0] ?? g.min ?? 0, v.range[1] ?? g.max ?? 0] : null;
    }
  const draft = draftAt(X),
    at = draft < 0 ? X.searches.length : draft,
    s: Search = {
      name: S.title.trim() || "First search",
      src: [...S.src].join(" and ") || "LinkedIn",
      ic: "search",
      sched: scheduleSaid(),
      f: schedule(),
      found: 0,
      fresh: 0,
      state: S.first === "now" ? "Not run yet" : "Scheduled",
      need: X.needs.indexOf(n),
      way: "wizard",
      at: new Date().toISOString(),
      search: S.srch,
      ...(S.boolTxt == null ? {} : { bool: S.boolTxt }),
      ...(read
        ? {
            fields: read.fields,
            ...(read.kg ? { kg: read.kg } : {}),
            kgl: read.kgl || [],
            kgf: read.kgf || [],
            kgo: read.kgo || []
          }
        : {})
    };
  X.searches[at] = s;
  /* its scheduled runs ask what the first run asks */
  if (real() && S.srch) Object.assign(s, { ask: bodyOf(askedFields(S.srch).fields, at, S.place || "").criteria });
  X.save("searches");
  if (read) X.save("needs");
  S.madeAt = at;
}

/* they join the need with the weights set here, confirmed by the person who created it */
function criteria(X: Needs, n: Need) {
  if (!S.ac.length) return;
  const added = X.addCrit(
      S.ac.map(c => ({
        name: c.name,
        importance: c.priority,
        source: c.def || c.name,
        must: !!c.must,
        ...(c.drafted ? { drafted: true, what: c.what || "", quote: c.quote || "", origin: c.origin } : {})
      }))
    ),
    m = X.model;
  added.forEach((c, i) => {
    const was = S.ac[i];
    if (!was.must && S.w[was.id] != null) m.S.w[c.id] = S.w[was.id];
  });
  m.S.from = "hand";
  X.save("model");
  m.apply();
  X.confirmCrit(n);
}
