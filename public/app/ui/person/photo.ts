/* A person's picture from the copy of the CRM, over the circle of their letters: the letters stay until it has loaded, and for good when it
   fails (a failed address is not asked again in this visit). A picture is never an input of anything. */
import { O01COPY } from "../copy.ts";
import { changed } from "./live.ts";

const loaded = new Set<string>(),
  failed = new Set<string>();
/** the address of the picture; "" when there is none to show */
export function photoOf(person: string, photo: string | null | undefined) {
  if (O01COPY?.mode !== "real" || !person || !photo) return "";
  const url = `/api/v3/copy/person/photo?person=${encodeURIComponent(person)}&v=${encodeURIComponent(photo)}`;
  return failed.has(url) ? "" : url;
}
export const isLoaded = (url: string) => loaded.has(url);
export const came = (url: string) => loaded.add(url);
export function gone(url: string) {
  failed.add(url);
  changed();
}
