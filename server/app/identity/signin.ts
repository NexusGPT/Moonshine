/* The sign-in way in use: the sign-in connector of the settings (connectors/<sign-in>/<name>/, loaded by the
   registry), handed over once by the server's start (server/server.ts useSignIn). From then on the identity of a
   request comes from a session of that connector ONLY: no header, query, cookie of another name or environment name
   gives one (caller.ts).

   sessionPerson(req) -> { id, email, name, administrator } | null
     - a connector with sessionOf(headers) (the local one): the library reads its own signed cookie;
     - any other: the cookie named by connector.sessionCookie() (else SESSION_COOKIE), its value given to the
       contract's personOf({ session }). */

export const SESSION_COOKIE = "moonshine.session";

/** What the sign-in reads of a request: its headers. */
export type Asked = { headers: import("node:http").IncomingHttpHeaders };
/** The sign-in connector the start hands over (server/connectors/contracts/sign-in.ts), as the identity part uses it. */
export type Account = { id: string | number; email?: string | null; name?: string | null; administrator?: boolean };
export type SignIn = {
  personOf: (asked: { session: string }) => Promise<Account | null>;
  sessionOf?: (headers: import("node:http").IncomingHttpHeaders) => Promise<Account | null>;
  sessionCookie?: () => string | null | Promise<string | null>;
  endAccount?: (asked: { accountId: string }) => Promise<{ ended?: number } | null>;
  label?: string;
  start?: (asked: { returnTo: string }) => unknown;
};
let active: { connector: SignIn; name: string | null } | null = null;

/** The start hands over the sign-in connector (null: none, an in-process router of a test). */
export function useSignIn(connector: SignIn | null, name: string | null = null) {
  active = connector ? { connector, name } : null;
}

/** { connector, name } of the start, or null. */
export const signInInUse = () => active;

/** The raw value of one cookie of a request, or null (reading only; the connector writes its cookies). */
export function cookieValue(req: Asked | undefined, name: string) {
  const header = req?.headers?.cookie;
  if (typeof header !== "string") return null;
  for (const part of header.split(";")) {
    const eq = part.indexOf("=");
    if (eq > 0 && part.slice(0, eq).trim() === name) return part.slice(eq + 1).trim();
  }
  return null;
}

/** The person of the request's session of the sign-in connector in use, or null. */
export async function sessionPerson(req: Asked) {
  const c = active?.connector;
  if (!c) return null;
  if (typeof c.sessionOf === "function") {
    const a = await c.sessionOf(req.headers ?? {});
    return a
      ? { id: String(a.id), email: a.email ?? null, name: a.name ?? null, administrator: a.administrator === true }
      : null;
  }
  const name = (typeof c.sessionCookie === "function" ? await c.sessionCookie() : null) || SESSION_COOKIE;
  const raw = cookieValue(req, name);
  if (!raw) return null;
  let session;
  try {
    session = decodeURIComponent(raw);
  } catch {
    return null;
  }
  const p = await c.personOf({ session });
  return p ? { id: String(p.id), email: p.email ?? null, name: p.name ?? null, administrator: false } : null;
}

/** The connector's own account of a session person (role words of the connector), when it offers accountOf. */
export async function accountOfRequest(req: Asked) {
  const c = active?.connector;
  if (!c || typeof c.sessionOf !== "function") return null;
  return c.sessionOf(req.headers ?? {});
}
