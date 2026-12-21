// else (same version, same length, same order, every need equal but for its new uid, hidden sample needs at their places, uids unique); it writes no
// other document; a list that already has its uids is not written. Content is compared with sorted keys (key order is not content).
// UIDBREAK=drop|move|change applies a wrong value to the copy every check reads (the proof that the checks can fail).
// UIDPROOF=1 prints the stored list and the written value side by side.
import "./lib/env.mjs";
export const UNID = "uid";
export const canon = v =>
  JSON.stringify(v, (k, x) =>
    x && typeof x === "object" && !Array.isArray(x)
      ? Object.fromEntries(
          Object.keys(x)
            .sort()
            .map(j => [j, x[j]])
        )
      : x
  );
export const uBreak = puts => {
  const c = JSON.parse(JSON.stringify(puts || {})),
    w = c["x.needs"],
    B = process.env.UIDBREAK || "";
  if (!B || !w || !Array.isArray(w.d) || w.d.length < 2) return c;
  if (B === "drop") w.d.pop();
  else if (B === "move") w.d.push(w.d.shift());
  else if (B === "change") w.d[w.d.length - 1] = { ...w.d[w.d.length - 1], state: "changed by the stand-in" };
  return c;
};
export const uidOnly = (stored, written) => {
  const S = stored && stored.d,
    W = written && written.d;
  if (!Array.isArray(S) || !Array.isArray(W) || written.v !== stored.v || S.length !== W.length)
    return { ok: false, why: "version or length", stored: S && S.length, written: W && W.length };
  const seen = new Set();
  for (let i = 0; i < S.length; i++) {
    const a = S[i],
      w = W[i];
    if (a == null || typeof a !== "object") {
      if (canon(a) !== canon(w)) return { ok: false, why: "place " + i };
      continue;
    }
    const u = w && w[UNID];
    if (typeof u !== "string" || !u || seen.has(u) || (a[UNID] != null && a[UNID] !== u))
      return { ok: false, why: "uid at place " + i };
    seen.add(u);
    const x = { ...w },
      y = { ...a };
    delete x[UNID];
    delete y[UNID];
    if (canon(x) !== canon(y)) {
      const ks = [...new Set([...Object.keys(x), ...Object.keys(y)])].filter(k => canon(x[k]) !== canon(y[k]));
      return {
        ok: false,
        why: "need changed or moved at place " + i,
        stored: y.need,
        written: x.need,
        fields: ks.map(k => [k, y[k] === undefined ? "(none)" : y[k], x[k] === undefined ? "(none)" : x[k]])
      };
    }
  }
  return { ok: true };
};
export const uidLess = docs => {
  const d = docs && docs["x.needs"] && docs["x.needs"].d;
  return Array.isArray(d) && d.some(n => n && typeof n === "object" && n[UNID] == null);
};
/* the writes of a FIRST load: puts (key -> value written), allow: keys the step allows besides (x.ui) */
export const loadWrites = (docs, puts0, allow = []) => {
  const puts = uBreak(puts0),
    keys = Object.keys(puts).filter(k => !allow.includes(k)),
    extra = keys.filter(k => k !== "x.needs");
  if (process.env.UIDPROOF && puts["x.needs"])
    console.log(
      "UIDPROOF " +
        JSON.stringify({
          stored: ((docs["x.needs"] || {}).d || []).map(n => n && [n.need, n.client, n[UNID] || null]),
          written: (puts["x.needs"].d || []).map(n => n && [n.need, n.client, n[UNID] || null])
        })
    );
  if (extra.length) return { ok: false, why: "other documents written", extra };
  if (!uidLess(docs))
    return keys.includes("x.needs") ? { ok: false, why: "a list that already has its uids was written" } : { ok: true };
  if (!keys.includes("x.needs")) return { ok: false, why: "no uid write of a list without uids" };
  const r = uidOnly(docs["x.needs"], puts["x.needs"]);
  if (process.env.UIDPROOF && !r.ok) console.log("UIDPROOF diff " + JSON.stringify(r));
  return r;
};
