/* What is done to the people of the open search: put in the need, skipped, walked through, looked up. */
import type { App, Person } from "../../../../src/screen-types.ts";
import { R, again, per, personOf, pid } from "./base.ts";
import { addMsg, askYes, keepAdded } from "./need-add.ts";
import { model } from "./model.ts";
import { ticked, untick, walk } from "./people-table.ts";
import { isOut } from "./rows.ts";
import { widen } from "./widen.ts";
import { tellFits } from "../found-feedback.ts";

/** puts people in the need at its first step; the page shows them there at once, then says what the store kept */
function add(K: App, places: number[], tail = "") {
  const one = places.length === 1 ? per(K, places[0]).short : null,
    k = places.length;
  for (const i of places) R.added.add(i);
  const kept = keepAdded(K, places);
  tellFits(K, places, true);
  kept.then(done => {
    K.toast(
      model(K).real
        ? addMsg(done, one, k, tail)
        : one
          ? `${one} added to the need${tail}`
          : `${k} people added to the need`
    );
    again(K);
  });
  again(K);
  return kept;
}
/** Add to the need: a person who fails a must-have is asked about first; `anyway` is the answer */
export function addPerson(K: App, i: number, anyway = false) {
  if (!anyway && isOut(K, per(K, i))) {
    R.askAdd = i;
    return again(K);
  }
  askYes(K, [i], () => {
    R.askAdd = null;
    return add(K, [i], anyway ? ", though a must-have fails" : "");
  });
}
export function addTicked(K: App, anyway = false) {
  const places = ticked();
  if (!anyway && places.some(i => per(K, i) && isOut(K, per(K, i)))) {
    R.askSel = true;
    return again(K);
  }
  askYes(K, places, () => {
    R.askSel = false;
    untick();
    return add(K, places);
  });
}

/** the person before or after the open one, in the order of the table */
export function step(K: App, d: number) {
  const ids = walk(),
    i = R.person == null ? -1 : ids.indexOf(R.person);
  R.person = ids[Math.max(0, Math.min(ids.length - 1, i + d))] ?? R.person;
  again(K);
}
export function skip(K: App) {
  const p = personOf(K);
  if (!p) return;
  tellFits(K, [pid(K, p)], false);
  K.toast(`${p.short} skipped in this search`);
  const ids = walk();
  R.person = ids[ids.indexOf(pid(K, p)) + 1] ?? null;
  again(K);
}
export function closePerson(K: App) {
  Object.assign(R, { full: false, person: null, askAdd: null });
  again(K);
}
/** one more search of every match, by a company, a school, a place, a title or a person */
export function widenBy(K: App, kind: string, value: string, p: Person | null = null) {
  const S = R.sel == null ? null : model(K).L[R.sel];
  if (S) widen(K, S, kind, value, p);
}
