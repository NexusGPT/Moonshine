/* Nothing leaves this machine. Test use only.
   F.listFor(query) -> the rows a query matches (all pages); a page is `limit` rows from the cursor "c<place>".
   F.script: answers to give instead, in order, one per call ({ status, body, headers } or null for the normal answer).
   F.records: handle -> full record. F.calls: every request { path, q, key }. */
import http from "node:http";

export const INVENTED_KEY = "invented-renidly-key-7731";

/** An invented search row: every field of shapes.json search_answer.data[0], invented values; a picture address to prove it is dropped. */
export function row(/** @type {number} */ i, extra = {}) {
  return {
    id: "rn-inv-" + i,
    entity_id: "ent-inv-" + i,
    url: "https://www.linkedin.com/in/inv-handle-" + i,
    handle: "inv-handle-" + i,
    first_name: "Invfirst" + i,
    last_name: "Invlast",
    is_creator: false,
    is_premium: false,
    is_influencer: false,
    is_open_to_work: i % 2 === 0,
    is_hiring: false,
    follower_count: 10 + i,
    connections_count: 20 + i,
    profile_pictures: [{ url: "https://pics.invalid/person-" + i + ".jpg", width: 100, height: 100 }],
    background_image: [],
    summary: "Invented summary " + i + " about building things at a startup.",
    headline: "Invented engineer " + i,
    geo: { city: "Ghent", full: "Ghent, Flemish Region, Belgium", country: "Belgium", countryCode: "BE" },
    languages: [
      { name: "Dutch", proficiency: "NATIVE_OR_BILINGUAL" },
      { name: "English", proficiency: "" }
    ],
    updated_at: "2026-11-30T10:00:00Z",
    geo_city: "Ghent",
    geo_full: "Ghent, Flemish Region, Belgium",
    geo_country: "Belgium",
    geo_country_code: "be",
    primary_language: "nl",
    ...extra
  };
}
/** An invented full record: every field of shapes.json profile_answer_data, invented values. */
export function record(/** @type {number} */ i, extra = {}) {
  return {
    ...row(i),
    background_image: [{ url: "https://pics.invalid/bg-" + i + ".jpg", width: 800, height: 200 }],
    full_positions: [
      {
        is_current: true,
        title: "Invented Lead Engineer",
        description: "Invented work.",
        location: "Ghent",
        organization_name: "Invented Robotics",
        organization_id: "org-inv-1",
        organization_url: "https://www.linkedin.com/company/invented-robotics",
        organization_logo: "https://pics.invalid/logo-1.png",
        organization_slug: "invented-robotics",
        start: { year: 2022, month: 3 },
        end: null,
        employment_type: "Full-time",
        organization_industry: "Invented Industry",
        organization_headcount_range: "11 - 50"
      },
      {
        is_current: true,
        title: "Invented Side Mentor",
        description: "Invented mentoring.",
        location: "Remote",
        organization_name: "Invented Club",
        organization_id: "org-inv-2",
        organization_url: "https://www.linkedin.com/company/invented-club",
        organization_logo: "https://pics.invalid/logo-2.png",
        organization_slug: "invented-club",
        start: { year: 2019, month: 1 },
        end: null,
        employment_type: "Part-time",
        organization_industry: "Invented Clubs",
        organization_headcount_range: "1-10 employees"
      },
      {
        is_current: false,
        title: "Invented Engineer",
        description: "Invented earlier work.",
        location: "Brussels",
        organization_name: "Invented Works",
        organization_id: "org-inv-3",
        organization_url: "https://www.linkedin.com/company/invented-works",
        organization_logo: "https://pics.invalid/logo-3.png",
        organization_slug: "invented-works",
        start: { year: 2015, month: 9 },
        end: { year: 2022, month: 2 },
        employment_type: "Full-time",
        organization_industry: "Invented Industry",
        organization_headcount_range: "51 - 200"
      }
    ],
    education: [
      {
        institution_id: "inst-inv-1",
        school_name: "Invented University",
        url: "https://www.linkedin.com/school/invented-university",
        degree: "Master",
        field_of_study: "Invented Studies",
        logo: [{ url: "https://pics.invalid/school-1.png", width: 50, height: 50 }],
        start: { year: 2010, month: 9 },
        end: { year: 2015, month: 6 }
      }
    ],
    skills: [
      { name: "Invented Skill A", normalized_name: "invented skill a", passed_assessment: false, source: "profile" },
      { name: "Invented Skill B", normalized_name: "invented skill b", passed_assessment: true, source: "profile" }
    ],
    certifications: [{ name: "Invented Certificate", authority: "Invented Board", start: { year: 2020, month: 5 } }],
    projects: [
      {
        title: "Invented Project",
        description: "Invented.",
        url: "https://invented.invalid/p",
        contributors: [{ firstName: "Invco", lastName: "Invlast", headline: "Invented", publicIdentifier: "inv-co" }],
        start: { year: 2021, month: 1 }
      }
    ],
    volunteering: [
      {
        title: "Invented Volunteer",
        cause: "Invented cause",
        description: "Invented.",
        start: { year: 2018, month: 1 },
        end: { year: 2019, month: 1 }
      }
    ],
    ...extra
  };
}

/** @typedef {{ path: string, q: { [name: string]: string }, key: string | string[] | null }} Call */
/** @typedef {{ status: number, body: unknown, headers?: { [name: string]: string } }} Scripted */
/** @typedef {{ calls: Call[], script: (Scripted | null)[], records: Map<string, unknown>, emails: Map<string, { email: string, catchAll?: boolean, confidence?: string }>, phones: Map<string, unknown>,
      listFor: (q: { [name: string]: string }) => unknown[], server?: http.Server, base?: string, stop?: () => Promise<void> }} Fake */
export async function startFake() {
  /** @type {Fake} */
  const F = { calls: [], script: [], records: new Map(), emails: new Map(), phones: new Map(), listFor: () => [] };
  const send = (
    /** @type {http.ServerResponse} */ res,
    /** @type {number} */ status,
    /** @type {unknown} */ body,
    /** @type {{ [name: string]: string }} */ headers = {}
  ) => {
    res.writeHead(status, { "content-type": "application/json", ...headers });
    res.end(typeof body === "string" ? body : JSON.stringify(body));
  };
  const server = http.createServer((req, res) => {
    const u = new URL(req.url ?? "", "http://127.0.0.1"),
      q = Object.fromEntries(u.searchParams);
    F.calls.push({ path: u.pathname, q, key: req.headers["x-renidly-apikey"] || null });
    const s = F.script.length ? F.script.shift() : null;
    if (s) return send(res, s.status, s.body, s.headers);
    if (u.pathname === "/api/data/v1/people/search") {
      const lim = Number(q.limit);
      if (!(lim >= 1 && lim <= 50))
        return send(res, 400, {
          success: false,
          statusCode: 400,
          message: "Validation failed",
          errors: { limit: "limit must be at most 50" }
        });
      const all = F.listFor(q),
        at = q.cursor ? Number(q.cursor.slice(1)) : 0,
        data = all.slice(at, at + lim),
        next = at + lim,
        more = next < all.length;
      return send(res, 200, {
        success: true,
        statusCode: 200,
        message: "OK",
        errors: null,
        data,
        pagination: { limit: lim, has_more: more, next_cursor: more ? "c" + next : "" }
      });
    }
    if (u.pathname === "/api/data/v1/people/profile") {
      const r = F.records.get(q.handle || q.id);
      return r
        ? send(res, 200, { success: true, statusCode: 200, message: "OK", errors: null, data: r })
        : send(res, 404, { success: false, statusCode: 404, message: "Not found", errors: null });
    }
    if (u.pathname === "/api/emails/v1/find/linkedin") {
      const e = F.emails.get(q.url);
      return send(res, 200, {
        success: true,
        statusCode: 200,
        message: "OK",
        errors: null,
        data: e
          ? {
              email: e.email,
              found: true,
              catch_all: !!e.catchAll,
              confidence: e.confidence || "high",
              first_name: "Invfirst",
              last_name: "Invlast",
              domain: "invented.invalid",
              company: "Invented Robotics",
              linkedin_url: q.url
            }
          : {
              email: "",
              found: false,
              catch_all: false,
              confidence: "low",
              first_name: "Invfirst",
              last_name: "Invlast",
              domain: "",
              company: "",
              linkedin_url: q.url
            }
      });
    }
    if (u.pathname === "/api/phones/v1/find") {
      const ph = F.phones.get(q.url);
      return send(res, 200, {
        success: true,
        statusCode: 200,
        message: "OK",
        errors: null,
        data: ph
          ? {
              found: true,
              phones: ph,
              person: {
                full_name: "Invfirst Invlast",
                first_name: "Invfirst",
                last_name: "Invlast",
                headline: "Invented",
                summary: "Invented",
                title: "Invented",
                linkedin_url: q.url,
                profile_picture: "https://pics.invalid/phone-person.jpg",
                location: "Ghent",
                industry: "Invented",
                follower_count: 1,
                is_premium: false,
                is_open_to_work: false,
                experience: [
                  {
                    company: "Invented Robotics",
                    title: "Invented",
                    company_url: "https://invented.invalid",
                    logo: "https://pics.invalid/phone-logo.png",
                    start_year: 2020,
                    end_year: 2022
                  }
                ],
                education: [{ school: "Invented University", degree: "Master", field: "Invented" }]
              }
            }
          : { found: false, person: null, phones: [] }
      });
    }
    return send(res, 404, { success: false, message: "no route" });
  });
  F.server = server;
  /** @type {Promise<void>} */
  const listening = new Promise(ok => server.listen(0, "127.0.0.1", ok));
  await listening;
  const address = server.address();
  F.base = `http://127.0.0.1:${address && typeof address === "object" ? address.port : 0}/api/data/v1`;
  F.stop = () =>
    new Promise(ok => {
      server.closeAllConnections();
      server.close(() => ok());
    });
  return F;
}
