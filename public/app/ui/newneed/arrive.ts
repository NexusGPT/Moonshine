/* Coming to New need: from nothing, with the draft of before offered; from a client or a request picked on another screen; or by a reload,
   which gives the form back at the step it was at. */
import type { App, Needs, Shared } from "../../../../src/screen-types.ts";
import { shared } from "../shared.ts";
import { forgetRequests, pickPool, pickRequest, pickSample } from "./copy.ts";
import { S, addTeam, clearDraft, offered, quietly, restart, restore, teamsOf } from "./state.ts";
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
  if (p.from === "jd") {
    S.tab = "paste";
    return;
  }
  const client = p.client || p.c;
  if (client && p.team) addTeam(X, client, p.team);
  Object.assign(S, {
    client: client || null,
    pool: !client,
    team: p.team || null,
    tab: "paste"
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
    /* a draft of before is offered beside it */
    S.offer = offered();
    quietly(() => take(X, picked));
  }
  return X;
}
