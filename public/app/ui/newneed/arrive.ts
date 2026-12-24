/* Coming to New need: from nothing, with the draft of before offered; from a client or a request picked on another screen; or by a reload,
   which gives the form back at the step it was at. */
import type { App, Needs, Shared } from "../../../../src/screen-types.ts";
import { shared } from "../shared.ts";
import { forgetRequests, pickPool, pickRequest, pickSample } from "./copy.ts";
import { S, addTeam, clearDraft, offered, putText, quietly, restart, restore, teamsOf } from "./state.ts";
import { guessTitle } from "./text.ts";
import { takeOver } from "./weights.ts";

type Pick = NonNullable<Shared["O01NNPICK"]>;

function take(X: Needs, p: Pick) {
  if (X.real && p.id) {
    pickRequest(X, {
      id: String(p.id),
      t: p.t ?? "",
      c: p.c ?? "",
      d: (p.d ?? "").replace(/^Received /, ""),
      place: p.place || null,
      team: p.team ?? "",
      noText: false
    });
    return;
  }
  if (!X.real && p.sample != null && X.crm[p.sample]) return pickSample(X, p.sample);
  if (p.pool) return pickPool();
  const client = p.from === "jd" ? p.client : p.client || p.c;
  if (client && p.team) addTeam(X, client, p.team);
  Object.assign(S, {
    client: client || null,
    pool: !client,
    team: p.team || null,
    tab: "paste",
    /* its first request is not picked over what was handed over */
    picked: p.from === "jd" ? client || null : null
  });
  if (p.id && p.t && client) {
    /* a request of the sample's copy: it has no text here, so the person pastes it */
    Object.assign(S, {
      team: p.team || teamsOf(X, client)[0] || null,
      boId: p.id,
      place: p.place || null,
      carry: { t: p.t, c: client },
      title: p.t,
      titled: true
    });
  } else if (p.from === "jd") {
    if (p.file) S.file = { name: p.file.name || "Job description", text: p.file.text };
    if (p.jd) {
      putText(p.jd);
      S.typed = true;
      S.title = guessTitle(X, p.jd);
    } else if (S.file) S.tab = "upload";
  }
  takeOver();
}

let opened = false;
/** the screen comes on: `loaded` says the page itself was loaded on it */
export function arrive(loaded: boolean) {
  const first = !opened;
  opened = true;
  if (shared.O01NNPICK) return;
  if (first && loaded) return restore();
  restart();
  forgetRequests();
  S.offer = offered();
  if (!S.offer) clearDraft();
}
/** before each drawing: what another screen handed over is read once, also while this one is open */
export function enter(K: App): Needs {
  if (!shared.O01) throw new Error("the needs are not loaded");
  const X = shared.O01(K),
    picked = shared.O01NNPICK;
  if (picked) {
    shared.O01NNPICK = null;
    restart();
    /* a draft of before is offered beside it; a text that was handed over is kept at once */
    if (picked.from !== "jd") S.offer = offered();
    quietly(() => take(X, picked));
  }
  return X;
}
