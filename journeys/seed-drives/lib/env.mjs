// Imported first by every carried script: the one address a script needs is MOONSHINE_BASE (the app's origin, for example
// http://127.0.0.1:6100). The names the scripts read inside (the app page, the sample app) are made from it when not set.
// A script that wants a second, "real data" app has no such app on the sample: it stops with a line that says so (needReal).
const base = String(process.env.MOONSHINE_BASE || "").replace(/\/+$/, "");
if (!/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(base)) {
  console.log(
    "RESULT: not run, MOONSHINE_BASE must be the address of the app on this machine, for example http://127.0.0.1:6100"
  );
  process.exit(2);
}
const page = base + "/app/ui/index.html";
// The app has one store: the page in "nostore" mode is the sample front, the same page with its store is the "real" front.
for (const n of ["APP_BASE", "SAMPLE_BASE", "APP_SAMPLE", "REAL_BASE", "APP_REAL"])
  if (!process.env[n]) process.env[n] = page;
if (!process.env.MS_BASE) process.env.MS_BASE = base;
export const MOONSHINE_BASE = base;
export const APP_PAGE = page;

// The app asks for a person: a first account (invented) is made on the empty database of the run (or signed in, when it is there), and every browser context a
// script opens carries its session. The scripts that make their own first account (the sign-out and the Welcome screen) opt out.
const OWN_ACCOUNT = /drive-(signout|welcome)\.mjs$/;
if (!OWN_ACCOUNT.test(process.argv[1] || "") && process.env.SEED_DRIVES_NO_SESSION !== "1") {
  const post = (p, body, cookie) =>
    fetch(base + p, {
      method: "POST",
      headers: { origin: base, "content-type": "application/json", ...(cookie ? { cookie } : {}) },
      body: JSON.stringify(body)
    });
  const jar = r => (r.headers.getSetCookie ? r.headers.getSetCookie() : []).map(c => c.split(";")[0]);
  const who = { email: "noor@example.com", password: "invented-password-of-the-journeys-7c2e", name: "Noor Example" };
  /* the account may be there already (a second script on the same app, --serve): sign in first, so no sign-up is refused there
     (the app closes an e-mail after five refusals); on the empty database of a run the one refused sign-in is followed by the sign-up */
  let up = await post("/api/auth/sign-in/email", { email: who.email, password: who.password });
  const first = up.status !== 200;
  if (first) up = await post("/api/auth/sign-up/email", who);
  if (up.status === 200) {
    const cookies = jar(up);
    if (first) await post("/api/welcome/first-team", { teamName: "Invented agency team" }, cookies.join("; "));
    const pw = await import("playwright");
    const chromium = (pw.default || pw).chromium,
      launch = chromium.launch.bind(chromium);
    const sign = async ctx => {
      await ctx.addCookies(
        cookies.map(c => {
          const i = c.indexOf("=");
          return { name: c.slice(0, i), value: c.slice(i + 1), url: base };
        })
      );
      return ctx;
    };
    chromium.launch = async (...a) => {
      const b = await launch(...a),
        newContext = b.newContext.bind(b);
      b.newContext = async o => sign(await newContext(o));
      b.newPage = async o => {
        const c = await b.newContext(o);
        const p = await c.newPage();
        p.close = (
          close =>
          async (...x) => {
            await close(...x);
            await c.close();
          }
        )(p.close.bind(p));
        return p;
      };
      return b;
    };
  }
}
