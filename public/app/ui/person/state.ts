/* The page of a person: which part and which score is open, and how the page is entered and left. */
import type { App, Person } from "../../../../src/screen-types.ts";
import { Q, data, idx } from "../people/members.ts";
import { AppStore } from "../store.ts";
import { esc as escFile } from "./files.ts";
import { readRecord } from "./record.ts";
import { placesOf } from "./talk.ts";

export type Tab = "profile" | "record" | "conv" | "notes" | "activity";
export const S: { tab: Tab; open: number | null; last: string } = {
  tab: "profile",
  open: null,
  last: ""
};

/** the person of the address: ?p= is their place in the list; the first one without it */
export function personOf(K: App): Person | null {
  data(K); /* a signed-in person: the invented people leave the list first */
  const place = Number(K.arg("p") || 0);
  return K.state() === "missing" ? null : (K.P[place] ?? null);
}
export function enter(K: App, state: string, p: Person) {
  /* who is in which need may have changed on another page */
  Q.M = null;
  void readRecord(K, p);
  const now = `${state}:${idx(K, p)}`;
  if (now === S.last) return;
  S.last = now;
  S.tab = state === "conversations" ? "conv" : "profile";
  S.open = state === "open" ? (placesOf(K, p)[0]?.n ?? null) : null;
  /* "Add to a need" stands in the top bar and can be pressed before this page is drawn: that window stays */
  if (Q.add.ids[0] !== idx(K, p)) Q.sheet = null;
}

/** the kind of message the list of conversations shows, kept for the next visit */
const kept = (): { ch: string } => AppStore.get("ui.person", { add: {}, out: {}, sc: {}, notes: {}, ch: "all" }, 1);
export const channel = () => kept().ch || "all";
export function setChannel(K: App, to: string) {
  kept().ch = to;
  AppStore.save("ui.person");
  K.redraw();
}

export function esc(K: App) {
  if (escFile()) return true;
  /* an open window or menu takes the key itself */
  if (document.querySelector("#view dialog[open], #view [popover]:popover-open")) return;
  if (S.open != null) {
    S.open = null;
    K.redraw();
    return true;
  }
  K.go("o01-people");
  return true;
}
