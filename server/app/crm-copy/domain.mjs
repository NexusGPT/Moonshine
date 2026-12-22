/* The web domain of a client (BUILD-SPEC "domain.mjs"): from its web address when filled; else the most frequent mail domain of its contacts
   that is not a free mail service; a tie gives none. `source` says which: "website" or "contacts". */

/** Free mail services: never taken as a client's domain. A name ending in one of these labels' domains is free too (see isFree). */
export const FREE_MAIL = Object.freeze([
  "gmail.com",
  "googlemail.com",
  "hotmail.com",
  "hotmail.fr",
  "hotmail.be",
  "hotmail.co.uk",
  "hotmail.de",
  "hotmail.it",
  "hotmail.es",
  "outlook.com",
  "outlook.fr",
  "outlook.be",
  "outlook.de",
  "outlook.es",
  "outlook.it",
  "live.com",
  "live.fr",
  "live.be",
  "live.nl",
  "live.co.uk",
  "msn.com",
  "yahoo.com",
  "yahoo.fr",
  "yahoo.be",
  "yahoo.co.uk",
  "yahoo.de",
  "yahoo.es",
  "yahoo.it",
  "ymail.com",
  "rocketmail.com",
  "icloud.com",
  "me.com",
  "mac.com",
  "aol.com",
  "aol.fr",
  "gmx.com",
  "gmx.de",
  "gmx.fr",
  "gmx.net",
  "web.de",
  "mail.com",
  "protonmail.com",
  "proton.me",
  "pm.me",
  "zoho.com",
  "yandex.com",
  "yandex.ru",
  "mail.ru",
  "orange.fr",
  "wanadoo.fr",
  "free.fr",
  "sfr.fr",
  "neuf.fr",
  "laposte.net",
  "bbox.fr",
  "numericable.fr",
  "club-internet.fr",
  "voila.fr",
  "skynet.be",
  "telenet.be",
  "proximus.be",
  "belgacom.net",
  "scarlet.be",
  "edpnet.be",
  "tiscali.fr",
  "tiscali.be",
  "hotmail.nl",
  "ziggo.nl",
  "kpnmail.nl",
  "t-online.de",
  "libero.it",
  "tin.it",
  "virgilio.it",
  "bluewin.ch",
  "sympatico.ca",
  "qq.com",
  "163.com",
  "126.com"
]);
const FREE = new Set(FREE_MAIL);

/** Whether a domain is a free mail service. @param {string} domain */
export const isFree = domain => FREE.has(domain);

/** The domain of a web address ("HTTP://WWW.Acme.com:8080/a?x=1" -> "acme.com"), or null when it is not one.
    @param {unknown} url */
export function domainOfWebsite(url) {
  if (typeof url !== "string") return null;
  let s = url.trim().toLowerCase();
  if (!s || /\s/.test(s)) return null;
  s = s
    .replace(/^[a-z][a-z0-9+.-]*:\/\//, "")
    .replace(/^[^@/]*@/, "")
    .split(/[/?#]/)[0]
    .replace(/:\d+$/, "")
    .replace(/^www\d*\./, "")
    .replace(/\.$/, "");
  return /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/.test(s) ? s : null;
}

/** The domain of a mail address, or null. @param {unknown} mail */
export function domainOfMail(mail) {
  if (typeof mail !== "string") return null;
  const at = mail.lastIndexOf("@");
  if (at < 1) return null;
  const d = mail
    .slice(at + 1)
    .trim()
    .toLowerCase()
    .replace(/\.$/, "");
  return /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/.test(d) ? d : null;
}

/** @param {{ website: unknown, emails?: unknown[] | null }} client
    @returns {{ domain: string|null, source: "website"|"contacts"|null }} */
export function pickDomain({ website, emails }) {
  const w = domainOfWebsite(website);
  if (w) return { domain: w, source: "website" };
  const count = new Map();
  for (const m of emails ?? []) {
    const d = domainOfMail(m);
    if (d && !isFree(d)) count.set(d, (count.get(d) ?? 0) + 1);
  }
  if (!count.size) return { domain: null, source: null };
  const ranked = [...count.entries()].sort((a, b) => b[1] - a[1]);
  if (ranked.length > 1 && ranked[0][1] === ranked[1][1]) return { domain: null, source: null };
  return { domain: ranked[0][0], source: "contacts" };
}
