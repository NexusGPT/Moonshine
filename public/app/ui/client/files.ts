/* The files kept for a client: the bytes are cut into pieces in the store of the app, as those of a need are, and read back when a file is
   opened or downloaded. */
import type { App } from "../../../../src/screen-types.ts";
import { AppStore } from "../store.ts";
import { APPBRAND } from "../words.ts";
import { docOf, keyOf, saveDoc } from "./record.ts";
import type { DocFile } from "./types.ts";

const MOST = 5 * 1024 * 1024,
  PIECE = 600_000;
const bytes = new Map<string, Uint8Array<ArrayBuffer>>(),
  reading = new Map<string, Promise<Uint8Array<ArrayBuffer>>>();
const pieceKey = (client: string, file: string, n: number) => `clientdoc-f.${keyOf(client, 40)}.${file}.${n}`;

/** who writes, and when: what a new note or file is signed with */
export function signed(K: App) {
  const name = AppStore.me()
      ?.email?.split("@")[0]
      .replace(/[._-]+/g, " "),
    who = K.H?.member || name?.replace(/\b\w/g, x => x.toUpperCase()) || "You";
  return { id: Math.random().toString(36).slice(2, 9), at: new Date().toISOString(), who: String(who) };
}
/** "Today 14:05", "Yesterday 09:30", "2 Dec 2026" */
export function whenAt(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(+d)) return "";
  const day = (x: Date) => new Date(x).setHours(0, 0, 0, 0),
    ago = Math.round((day(new Date()) - day(d)) / 864e5),
    time = d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  if (ago === 0) return `Today ${time}`;
  if (ago === 1) return `Yesterday ${time}`;
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}
export const sizeSaid = (n: number) =>
  n < 1024 ? `${n} B` : n < 1048576 ? `${Math.round(n / 1024)} KB` : `${(n / 1048576).toFixed(1)} MB`;

const encode = (u: Uint8Array) => {
  let s = "";
  for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768));
  return btoa(s);
};
const decode = (piece: unknown) => {
  if (!piece || typeof piece !== "object" || !("d" in piece) || typeof piece.d !== "string")
    throw new Error("a piece is missing");
  return Uint8Array.from(atob(piece.d), c => c.charCodeAt(0));
};
export function bytesOf(client: string, f: DocFile) {
  const got = bytes.get(f.id);
  if (got) return Promise.resolve(got);
  const now = reading.get(f.id);
  if (now) return now;
  if (!f.n) return Promise.reject(new Error("no pieces"));
  const all = Promise.all(Array.from({ length: f.n }, (_, k) => AppStore.load(pieceKey(client, f.id, k), 1)))
    .then(async pieces => {
      const u = new Uint8Array(await new Blob(pieces.map(decode)).arrayBuffer());
      bytes.set(f.id, u);
      return u;
    })
    .finally(() => reading.delete(f.id));
  reading.set(f.id, all);
  return all;
}

export const filesOf = (client: string) => [...docOf(client).files].sort((a, b) => b.at.localeCompare(a.at));
/** keeps the files; answers with what could not be kept and why */
export async function addFiles(K: App, client: string, files: File[]) {
  const wrong: string[] = [];
  for (const file of files) {
    if (file.size > MOST) {
      wrong.push(`“${file.name}” is ${sizeSaid(file.size)}. A file can be 5 MB at most, so it was not added.`);
      continue;
    }
    try {
      const u = new Uint8Array(await file.arrayBuffer()),
        { who, ...sign } = signed(K),
        f = { ...sign, by: who, name: file.name, mime: file.type, size: file.size, n: 0 };
      bytes.set(f.id, u);
      if (!AppStore.off) {
        const s = encode(u);
        f.n = Math.max(1, Math.ceil(s.length / PIECE));
        for (let k = 0; k < f.n; k++)
          AppStore.set(pieceKey(client, f.id, k), { d: s.slice(k * PIECE, (k + 1) * PIECE) }, 1);
      }
      docOf(client).files.push(f);
    } catch {
      wrong.push(`“${file.name}” could not be read, so it was not added.`);
    }
  }
  saveDoc(client);
  return wrong.join(" ");
}
export function removeFile(client: string, f: DocFile) {
  const doc = docOf(client);
  doc.files = doc.files.filter(x => x.id !== f.id);
  bytes.delete(f.id);
  if (!AppStore.off) for (let k = 0; k < (f.n ?? 0); k++) AppStore.set(pieceKey(client, f.id, k), null, 1);
  saveDoc(client);
}
/** saves a file on the person's computer; answers with what went wrong */
export async function download(client: string, f: DocFile) {
  try {
    const url = URL.createObjectURL(
      new Blob([await bytesOf(client, f)], { type: f.mime || "application/octet-stream" })
    );
    Object.assign(document.createElement("a"), { href: url, download: f.name }).click();
    setTimeout(() => URL.revokeObjectURL(url), 8000);
    return "";
  } catch {
    return `“${f.name}” could not be read from ${APPBRAND.name}. Try again in a moment.`;
  }
}
