/* A connector that needs more than a key (an address, a user, a model) asks for each value in its Connect window, and the
   window packs them in one: each value through encodeURIComponent, joined by | (pack() of public/app/_kit/connect-kit.js).
   So they are kept sealed together, and one of them is never changed without the others being typed again: a new address
   never receives the old key. */

/** The values of a packed key, in the order the window packed them; null for anything else, such as a plain key kept
    before the window asked for more. */
export function unpack(key: unknown, count: number): string[] | null {
  const parts = typeof key === "string" ? key.split("|") : [];
  if (parts.length !== count) return null;
  try {
    return parts.map(p => decodeURIComponent(p));
  } catch {
    return null;
  }
}
