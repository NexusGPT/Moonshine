// The icon of a company (K1 to K3: the site reader; L1 to L5: the company-logos connector). node --test server/app/routes/v3/icon.test.ts
// The route asks the company-logos connector of the settings. K1 to K3 give it the site connector (connectors/company-logos/site,
// makeSite: its reader lib/reader.ts) on a fake transport: a fake `get` (one request) and a fake `lookup` (the name service); a fresh
// connector for each ask, so only the route's own memory keeps an answer. The core holds no copy of that reader (K0). L1 to L5 use the contracts' fixture connector (server/connectors/fixtures/company-logos, invented data).
// No outside request is made. The route is reached through the real router, as the app reaches it.
import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const { createAppRouter } = await import(pathToFileURL(path.join(here, "../../router.ts")).href);
/* setLogoConnector takes what a connector answers, however wrong: L4 hands it answers outside the contract. */
type Icon = Partial<Omit<typeof import("./icon.ts"), "setLogoConnector">> & {
  setLogoConnector?: (c?: {
    label?: string;
    find: (input: { company: string; site?: string | null }) => unknown;
  }) => void;
  importError?: string;
  siteIcon?: unknown;
  setIconDeps?: unknown;
};
let icon: Icon = {};
try {
  icon = await import(pathToFileURL(path.join(here, "icon.ts")).href);
} catch (e) {
  icon = { importError: String(e?.message ?? e) };
}
const { makeSite } = await import(
  pathToFileURL(path.join(here, "../../../../connectors/company-logos/site/index.ts")).href
);
const { checkedLookup } = await import(
  pathToFileURL(path.join(here, "../../../../connectors/company-logos/site/lib/reader.ts")).href
);
const fixtureLogos = (
  await import(pathToFileURL(path.join(here, "../../../connectors/fixtures/company-logos/index.mjs")).href)
).default;

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(40, 1)]);
const FAV = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  Buffer.alloc(40, 2)
]); /* the favicon's bytes */
const SIGNED = { "x-vibe-auth-via": "session", "x-vibe-user-id": "u1", "x-vibe-user-email": "member@example.test" };

let calls: string[] = [];
let site = {};
let dnsMap = {};
const fakeGet = async (url: string, { maxBytes = Infinity }: { maxBytes?: number } = {}) => {
  calls.push(url);
  const s = site[url];
  if (!s) return { status: 404, headers: {}, body: Buffer.alloc(0) };
  if (s.throw) throw new Error(s.throw);
  const body = Buffer.isBuffer(s.body) ? s.body : Buffer.from(String(s.body ?? ""));
  return {
    status: s.status ?? 200,
    headers: s.headers ?? {},
    body: body.length > maxBytes ? body.subarray(0, maxBytes + 1) : body
  };
};
const fakeLookup = async host => {
  if (dnsMap[host]) return dnsMap[host];
  return [{ address: "93.184.216.34", family: 4 }];
};

let asked: { company: string; site: string }[] = [];
/* The site connector on the fake transport (transport.get, transport.lookup); a new one for each ask, so it keeps nothing itself. */
const transport = { get: fakeGet, lookup: fakeLookup };
const siteStandIn = {
  label: "Site connector on a fake transport (test)",
  find: async input => {
    asked.push({ company: input.company, site: input.site });
    return makeSite({
      get: (...a: Parameters<typeof fakeGet>) => transport.get(...a),
      lookup: (host: string) => transport.lookup(host)
    }).find(input);
  }
};
let server;
let base;
before(async () => {
  Object.assign(transport, { get: fakeGet, lookup: fakeLookup });
  icon.setLogoConnector?.(siteStandIn);
  const router = await createAppRouter({ db: {}, roots: [here] });
  server = http.createServer((req, res) => {
    assert.ok(req.url);
    router.handle(req, res, new URL(req.url, "http://localhost"));
  });
  await new Promise(r => server.listen(0, "127.0.0.1", r));
  const address = server.address();
  base = `http://127.0.0.1:${typeof address === "object" && address ? address.port : 0}`;
});
after(() => new Promise(r => server.close(r)));
beforeEach(() => {
  calls = [];
  asked = [];
  site = {};
  dnsMap = {};
  icon.setLogoConnector?.(siteStandIn);
  if (typeof icon.clearIconCache === "function") icon.clearIconCache?.();
});

const ask = async (domain: string, headers: { [name: string]: string } = SIGNED) => {
  const res = await fetch(`${base}/api/v3/icon?domain=${encodeURIComponent(domain)}`, { headers });
  const body = Buffer.from(await res.arrayBuffer());
  return { status: res.status, type: res.headers.get("content-type"), cache: res.headers.get("cache-control"), body };
};
/* A refusal or a miss of the icon route: 404 with the route's own short message, never "no route for" and never the far site's text. */
const refused = r => {
  assert.equal(r.status, 404);
  const t = r.body.toString();
  assert.match(t, /no icon for this domain/);
  assert.ok(!t.includes("far site"), t);
};
const html = links => ({
  status: 200,
  headers: { "content-type": "text/html; charset=utf-8" },
  body: `<html><head>${links}</head><body>far site page text</body></html>`
});
const img = (buf, type = "image/png") => ({ status: 200, headers: { "content-type": type }, body: buf });

test("K0 the core holds no second copy of the site reader: icon.ts makes no request of its own", async () => {
  const { readFileSync } = await import("node:fs");
  const src = readFileSync(path.join(here, "icon.ts"), "utf8");
  assert.equal(icon.siteIcon, undefined);
  assert.equal(icon.setIconDeps, undefined);
  assert.ok(!/from "node:(https|dns\/promises)"/.test(src), "icon.ts imports no request and no name service");
  for (const fn of ["isPublicAddress", "iconLinks", "checkedLookup"])
    assert.ok(!new RegExp(`function ${fn}\\b`).test(src), fn + " is not defined in icon.ts");
});

test("K1 the largest icon link of the home page is answered, cached for one day", async () => {
  site["https://acme-corp.com/"] = html(
    '<link rel="icon" href="/small.png" sizes="16x16"><link rel="apple-touch-icon" href="https://cdn.acme-corp.com/big.png" sizes="180x180"><link rel="icon" href="/mid.png" sizes="32x32">'
  );
  site["https://cdn.acme-corp.com/big.png"] = img(PNG);
  const r = await ask("acme-corp.com");
  assert.equal(r.status, 200);
  assert.equal(r.type, "image/png");
  assert.match(r.cache || "", /max-age=86400/);
  assert.deepEqual(r.body, PNG);
  assert.deepEqual(calls, ["https://acme-corp.com/", "https://cdn.acme-corp.com/big.png"]);
});

test("K1 a page with no icon link falls back to /favicon.ico", async () => {
  site["https://plain-site.org/"] = html("<title>x</title>");
  site["https://plain-site.org/favicon.ico"] = img(FAV, "image/x-icon");
  const r = await ask("plain-site.org");
  assert.equal(r.status, 200);
  assert.deepEqual(r.body, FAV);
  assert.deepEqual(calls, ["https://plain-site.org/", "https://plain-site.org/favicon.ico"]);
});

test("K1 a home page that fails still falls back to /favicon.ico", async () => {
  site["https://down-page.net/"] = { status: 500, body: "far site error text" };
  site["https://down-page.net/favicon.ico"] = img(FAV, "image/vnd.microsoft.icon");
  const r = await ask("down-page.net");
  assert.equal(r.status, 200);
  assert.deepEqual(r.body, FAV);
});

test("K1 only a signed-in person may ask", async () => {
  site["https://acme-corp.com/favicon.ico"] = img(FAV, "image/x-icon");
  const r = await ask("acme-corp.com", {});
  assert.equal(r.status, 401);
  assert.equal(calls.length, 0);
});

for (const bad of [
  "127.0.0.1",
  "10.0.0.8",
  "localhost",
  "intranet",
  "a..b.com",
  "-bad.com",
  "acme.c",
  "acme.c0m",
  "acme.com:8080",
  "acme.com/path",
  "person14@example.com",
  "[::1]",
  "acme.example",
  "acme.localhost",
  ""
]) {
  test(`K2 the name ${JSON.stringify(bad)} is refused with 404 and no request`, async () => {
    const r = await ask(bad);
    refused(r);
    assert.equal(calls.length, 0);
  });
}

for (const [label, addrs] of [
  ["loopback", [{ address: "127.0.0.1", family: 4 }]],
  ["private 10", [{ address: "10.1.2.3", family: 4 }]],
  ["private 172.16", [{ address: "172.20.0.1", family: 4 }]],
  ["private 192.168", [{ address: "192.168.1.1", family: 4 }]],
  ["link-local", [{ address: "169.254.169.254", family: 4 }]],
  ["IPv6 loopback", [{ address: "::1", family: 6 }]],
  ["IPv6 unique local", [{ address: "fd00::1", family: 6 }]],
  ["IPv6 link-local", [{ address: "fe80::1", family: 6 }]],
  ["IPv4 mapped loopback", [{ address: "::ffff:127.0.0.1", family: 6 }]],
  [
    "one public and one private",
    [
      { address: "93.184.216.34", family: 4 },
      { address: "10.0.0.1", family: 4 }
    ]
  ]
]) {
  test(`K2 a name that resolves to ${label} is refused with no request`, async () => {
    dnsMap["inside-trick.com"] = addrs;
    site["https://inside-trick.com/favicon.ico"] = img(FAV, "image/x-icon");
    const r = await ask("inside-trick.com");
    refused(r);
    assert.equal(calls.length, 0);
  });
}

test("K2 a redirect to a private name is refused, the far body is not answered", async () => {
  dnsMap["inner.corp-lan.com"] = [{ address: "10.0.0.5", family: 4 }];
  site["https://redir-one.com/"] = { status: 302, headers: { location: "https://inner.corp-lan.com/" }, body: "" };
  site["https://redir-one.com/favicon.ico"] = {
    status: 302,
    headers: { location: "https://inner.corp-lan.com/favicon.ico" },
    body: ""
  };
  site["https://inner.corp-lan.com/favicon.ico"] = img(FAV, "image/x-icon");
  const r = await ask("redir-one.com");
  refused(r);
  assert.ok(!calls.some(u => u.includes("inner.corp-lan.com")), JSON.stringify(calls));
  assert.ok(!r.body.toString().includes("far site"));
});

test("K2 a redirect to http is refused", async () => {
  site["https://redir-two.com/"] = { status: 301, headers: { location: "http://redir-two.com/" }, body: "" };
  site["https://redir-two.com/favicon.ico"] = {
    status: 301,
    headers: { location: "http://redir-two.com/favicon.ico" },
    body: ""
  };
  const r = await ask("redir-two.com");
  refused(r);
  assert.ok(!calls.some(u => u.startsWith("http:")), JSON.stringify(calls));
});

test("K2 three redirects are followed, a fourth is refused", async () => {
  site["https://hops.com/"] = html("");
  site["https://hops.com/favicon.ico"] = { status: 302, headers: { location: "/a.ico" } };
  site["https://hops.com/a.ico"] = { status: 302, headers: { location: "/b.ico" } };
  site["https://hops.com/b.ico"] = { status: 302, headers: { location: "/c.ico" } };
  site["https://hops.com/c.ico"] = img(FAV, "image/x-icon");
  assert.equal((await ask("hops.com")).status, 200);
  icon.clearIconCache?.();
  calls = [];
  site["https://hops.com/c.ico"] = { status: 302, headers: { location: "/d.ico" } };
  site["https://hops.com/d.ico"] = img(FAV, "image/x-icon");
  const r = await ask("hops.com");
  refused(r);
  assert.ok(!calls.includes("https://hops.com/d.ico"), JSON.stringify(calls));
});

test("K2 an image larger than 150 KB, a non-image type and an SVG are refused", async () => {
  site["https://big-icon.com/"] = html('<link rel="icon" href="/big.png">');
  site["https://big-icon.com/big.png"] = img(Buffer.concat([PNG, Buffer.alloc(150 * 1024)]));
  site["https://big-icon.com/favicon.ico"] = {
    status: 200,
    headers: { "content-type": "text/html" },
    body: "<html>far site</html>"
  };
  let r = await ask("big-icon.com");
  refused(r);
  assert.ok(!r.body.toString().includes("far site"));
  icon.clearIconCache?.();
  site["https://svg-icon.com/"] = html('<link rel="icon" href="/i.svg" type="image/svg+xml">');
  site["https://svg-icon.com/i.svg"] = {
    status: 200,
    headers: { "content-type": "image/svg+xml" },
    body: "<svg xmlns='http://www.w3.org/2000/svg'><script>1</script></svg>"
  };
  site["https://svg-icon.com/favicon.ico"] = {
    status: 200,
    headers: { "content-type": "image/svg+xml" },
    body: "<svg/>"
  };
  r = await ask("svg-icon.com");
  refused(r);
});

test("K2 a page larger than 300 KB is not read for links: the fallback is used", async () => {
  site["https://huge-page.com/"] = html(`${"x".repeat(301 * 1024)}<link rel="icon" href="/late.png">`);
  site["https://huge-page.com/late.png"] = img(PNG);
  site["https://huge-page.com/favicon.ico"] = img(FAV, "image/x-icon");
  const r = await ask("huge-page.com");
  assert.equal(r.status, 200);
  assert.deepEqual(r.body, FAV);
  assert.ok(!calls.includes("https://huge-page.com/late.png"));
});

test("K2 every request asks for 3 seconds at most and the limits of the brief", async () => {
  const seen: { url: string; timeoutMs?: number; maxBytes?: number }[] = [];
  transport.get = async (url, o) => {
    seen.push({ url, ...o });
    return fakeGet(url, o);
  };
  site["https://limits.com/"] = html('<link rel="icon" href="/i.png">');
  site["https://limits.com/i.png"] = img(PNG);
  await ask("limits.com");
  transport.get = fakeGet;
  assert.deepEqual(
    seen.map(s => [s.url, s.timeoutMs, s.maxBytes]),
    [
      ["https://limits.com/", 3000, 300 * 1024],
      ["https://limits.com/i.png", 3000, 150 * 1024]
    ]
  );
});

test("K2 the default request refuses a connection to a private address (the address used to connect is checked)", async () => {
  const lk = checkedLookup(async () => [{ address: "127.0.0.1", family: 4 }]);
  const err = await new Promise(r => lk("x.com", { all: true }, e => r(e)));
  assert.ok(err instanceof Error);
  const lk2 = checkedLookup(async () => [{ address: "93.184.216.34", family: 4 }]);
  const got = await new Promise(r => lk2("x.com", {}, (e, a, f) => r([e, a, f])));
  assert.deepEqual(got, [null, "93.184.216.34", 4]);
});

test("K3 a second ask makes no outside request, a miss is kept too", async () => {
  site["https://acme-corp.com/"] = html('<link rel="icon" href="/i.png">');
  site["https://acme-corp.com/i.png"] = img(PNG);
  await ask("acme-corp.com");
  const n = calls.length;
  const r2 = await ask("ACME-corp.com");
  assert.equal(r2.status, 200);
  assert.equal(calls.length, n);
  await ask("nothing-here.com");
  const m = calls.length;
  assert.equal((await ask("nothing-here.com")).status, 404);
  assert.equal(calls.length, m);
});

test("K3 at most 500 domains are kept, the oldest leaves first, an entry lasts one day", async () => {
  assert.equal(icon.CACHE_MAX, 500);
  assert.equal(icon.CACHE_MS, 86400000);
  for (let i = 0; i < 501; i++) await ask(`site-${i}.com`);
  assert.equal(icon.cacheSize?.(), 500);
  calls = [];
  await ask("site-500.com");
  assert.equal(calls.length, 0);
  await ask("site-0.com");
  assert.ok(calls.length > 0);
  calls = [];
  const realNow = Date.now;
  try {
    Date.now = () => realNow() + 86400000 + 1000;
    await ask("site-500.com");
  } finally {
    Date.now = realNow;
  }
  assert.ok(calls.length > 0);
});

const askCompany = async (domain: string, company: string, headers: { [name: string]: string } = SIGNED) => {
  const res = await fetch(
    `${base}/api/v3/icon?domain=${encodeURIComponent(domain)}&company=${encodeURIComponent(company)}`,
    { headers }
  );
  const body = Buffer.from(await res.arrayBuffer());
  return {
    status: res.status,
    type: res.headers.get("content-type"),
    csp: res.headers.get("content-security-policy"),
    body
  };
};
const FIXTURE_PIXEL = Buffer.from((await fixtureLogos.find({ company: "Brivane" })).picture.base64, "base64");

test("L1 the route answers the picture of the fixture company-logos connector; the core itself asks no site", async () => {
  icon.setLogoConnector?.(fixtureLogos);
  const r = await askCompany("brivane-invented.org", "Brivane");
  assert.equal(r.status, 200);
  assert.equal(r.type, "image/png");
  assert.deepEqual(r.body, FIXTURE_PIXEL);
  assert.equal(calls.length, 0, "no request from the core");
});

test("L2 a company the connector has no picture for answers 404 with the route's own words", async () => {
  icon.setLogoConnector?.(fixtureLogos);
  refused(await askCompany("nobody-invented.org", "Nobody Invented"));
});

test("L3 the connector is asked { company, site }: the company of the request, else the host; the site is the clean host", async () => {
  const seen: { company: string; site?: string | null }[] = [];
  icon.setLogoConnector?.({
    label: "x",
    find: async input => {
      seen.push(input);
      return { picture: null, via: "test" };
    }
  });
  await askCompany("Kadenwyck-Invented.org", "Kadenwyck");
  await ask("lumenhal-invented.org");
  assert.deepEqual(seen, [
    { company: "Kadenwyck", site: "kadenwyck-invented.org" },
    { company: "lumenhal-invented.org", site: "lumenhal-invented.org" }
  ]);
});

test("L4 a connector that throws, or answers outside its contract or with bytes of another type, answers 404 and never its own text", async () => {
  const answers = [
    () => {
      throw new Error("far service text");
    },
    () => ({ picture: { type: "gif", base64: PNG.toString("base64") }, via: "test" }),
    () => ({ picture: { type: "png", base64: PNG.toString("base64") } }),
    () => ({
      picture: { type: "png", base64: Buffer.from("<svg><script>1</script></svg>").toString("base64") },
      via: "test"
    }),
    () => ({ picture: { type: "jpg", base64: PNG.toString("base64") }, via: "test" })
  ];
  for (const [i, a] of answers.entries()) {
    icon.clearIconCache?.();
    icon.setLogoConnector?.({ label: "x", find: async () => a() });
    const r = await askCompany(`odd-${i}.org`, "Brivane");
    refused(r);
    assert.ok(!r.body.toString().includes("far service"), `answer ${i}`);
  }
});

test("L4 a connector that throws is asked again next time; a found picture is kept for a day", async () => {
  let n = 0,
    fail = true;
  icon.setLogoConnector?.({
    label: "x",
    find: async () => {
      n++;
      if (fail) throw new Error("down");
      return { picture: { type: "png", base64: PNG.toString("base64") }, via: "test" };
    }
  });
  refused(await askCompany("flaky-invented.org", "Brivane"));
  fail = false;
  assert.equal((await askCompany("flaky-invented.org", "Brivane")).status, 200);
  assert.equal((await askCompany("flaky-invented.org", "Brivane")).status, 200);
  assert.equal(n, 2);
});

test("L5 an SVG picture of the connector is answered as SVG in a sandbox, so a script in it never runs", async () => {
  const svg = Buffer.from(
    "<svg xmlns='http://www.w3.org/2000/svg' width='4' height='4'><rect width='4' height='4'/></svg>"
  );
  icon.setLogoConnector?.({
    label: "x",
    find: async () => ({ picture: { type: "svg", base64: svg.toString("base64") }, via: "test" })
  });
  const r = await askCompany("svg-invented.org", "Brivane");
  assert.equal(r.status, 200);
  assert.equal(r.type, "image/svg+xml");
  assert.ok(r.csp);
  assert.match(r.csp, /default-src 'none'/);
  assert.match(r.csp, /sandbox/);
  assert.deepEqual(r.body, svg);
});

test("L6 with no connector set, the route asks the company-logos connector the settings name (the fixture settings)", async () => {
  const { forgetSettings } = await import(pathToFileURL(path.join(here, "../../../settings/load.ts")).href);
  const { forgetConnectors } = await import(pathToFileURL(path.join(here, "../../../connectors/registry.ts")).href);
  const was = process.env.MOONSHINE_SETTINGS;
  process.env.MOONSHINE_SETTINGS = "server/connectors/fixtures/settings.yaml";
  forgetSettings();
  forgetConnectors();
  try {
    icon.setLogoConnector?.(undefined);
    const r = await askCompany("ibervane-invented.org", "Ibervane");
    assert.equal(r.status, 200);
    assert.deepEqual(r.body, FIXTURE_PIXEL);
    assert.equal(calls.length, 0);
  } finally {
    if (was === undefined) delete process.env.MOONSHINE_SETTINGS;
    else process.env.MOONSHINE_SETTINGS = was;
    forgetSettings();
    forgetConnectors();
  }
});
