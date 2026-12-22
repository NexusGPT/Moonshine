/* The stream hub: who is connected, and the recent events of each person.

   In memory, in one process. The hosted app runs one container, so one hub sees every
   connection. With two containers an event published in one never reaches a connection
   held by the other, and a reconnect landing on the other container finds no kept events.

   Per person:  lastSeq (the last id given), events (kept for a reconnect), conns (live).
   Per session: one live connection per browser session id (sid); a second connect with
   the same sid ends the first.

   seq: rises by one per event (heartbeats included) for each person. A person's counter
   starts at the clock in milliseconds when the hub first sees that person, so ids stay
   above any id given before a restart or before the person's entry was swept, as long as
   a person gets fewer than one event per millisecond on average. */

import { streamEventSchema } from "../../../src/contracts/index.ts";
import { HEARTBEAT_MS, KEEP_EVENTS, KEEP_MS, SWEEP_MS } from "./constants.ts";
import { firstFlush, frameOf, streamHeaders } from "./sse.ts";

export class StreamEventError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "StreamEventError";
  }
}

/** One live connection of a person's browser session. */
export type Conn = {
  personId: string;
  sid: string;
  res: import("node:http").ServerResponse;
  closed: boolean;
  timer: ReturnType<typeof setInterval> | null;
  openedAt: number;
};
export type Kept = { lastSeq: number; events: { seq: number; atMs: number; frame: string }[]; conns: Set<Conn> };

export function createStreamHub({
  heartbeatMs = HEARTBEAT_MS,
  keepEvents = KEEP_EVENTS,
  keepMs = KEEP_MS,
  sweepMs = SWEEP_MS,
  now = Date.now
}: {
  heartbeatMs?: number;
  keepEvents?: number;
  keepMs?: number;
  sweepMs?: number;
  now?: () => number;
} = {}) {
  const people: Map<string, Kept> = new Map();
  /** sid -> live connection */
  const sessions: Map<string, Conn> = new Map();

  function personOf(personId: string) {
    let p = people.get(personId);
    if (!p) {
      p = { lastSeq: now(), events: [], conns: new Set() };
      people.set(personId, p);
    }
    return p;
  }

  function trim(p: Kept) {
    const cutoff = now() - keepMs;
    let drop = Math.max(0, p.events.length - keepEvents);
    while (drop < p.events.length && p.events[drop].atMs < cutoff) drop += 1;
    if (drop > 0) p.events.splice(0, drop);
  }

  /** Builds, checks and numbers one event for `personId`; throws StreamEventError on a bad event. */
  function stamp(personId: string, event: string | undefined, payload: unknown) {
    const p = personOf(personId);
    const envelope = { seq: p.lastSeq + 1, event, at: new Date(now()).toISOString(), to: personId, payload };
    const parsed = streamEventSchema.safeParse(envelope);
    if (!parsed.success) {
      const why = parsed.error.issues.map(i => `${i.path.join(".") || "(event)"}: ${i.message}`).join("; ");
      throw new StreamEventError(`stream event ${JSON.stringify(event)} for ${personId} refused: ${why}`);
    }
    p.lastSeq = envelope.seq;
    return { p, envelope };
  }

  function write(conn: Conn, frame: string) {
    if (conn.closed) return;
    conn.res.write(frame);
  }

  function drop(conn: Conn, why: string) {
    if (conn.closed) return;
    conn.closed = true;
    if (conn.timer) clearInterval(conn.timer);
    const p = people.get(conn.personId);
    if (p) p.conns.delete(conn);
    if (sessions.get(conn.sid) === conn) sessions.delete(conn.sid);
    if (why === "replaced" && !conn.res.writableEnded) conn.res.end();
  }

  /**
   * Sends one event to every live connection of `personId` and keeps it for a reconnect.
   * @param event a contract event name (never "heartbeat") and its payload;
   * one left out is refused by the contract check, like every bad event
   * @returns the StreamEvent as sent ({ seq, event, at, to, payload })
   */
  function publish(personId: string, { event, payload }: { event?: string; payload?: unknown } = {}) {
    if (typeof personId !== "string" || personId === "") throw new StreamEventError("publish needs a person id");
    if (event === "heartbeat") throw new StreamEventError("heartbeats are sent by the hub, never published");
    const { p, envelope } = stamp(personId, event, payload);
    const frame = frameOf(envelope);
    p.events.push({ seq: envelope.seq, atMs: now(), frame });
    trim(p);
    for (const conn of p.conns) write(conn, frame);
    return envelope;
  }

  /**
   * Opens the stream on `res` for one person and one browser session.
   * Order: headers, first flush, the kept events after `lastEventId` (oldest first), then
   * live events. Replay and registration happen in the same tick, so no event falls between.
   */
  function connect({
    personId,
    sid,
    lastEventId,
    req,
    res,
    requestId
  }: {
    personId: string;
    sid: string;
    lastEventId: number | null;
    req: import("node:http").IncomingMessage;
    res: import("node:http").ServerResponse;
    requestId: string;
  }) {
    const old = sessions.get(sid);
    if (old) drop(old, "replaced");

    req.socket.setNoDelay(true);
    req.socket.setKeepAlive(true);
    res.writeHead(200, streamHeaders(requestId));
    res.write(firstFlush());

    const p = personOf(personId);
    const conn: Conn = { personId, sid, res, closed: false, timer: null, openedAt: now() };
    if (lastEventId !== null) {
      trim(p);
      for (const e of p.events) if (e.seq > lastEventId) write(conn, e.frame);
    }
    p.conns.add(conn);
    sessions.set(sid, conn);

    conn.timer = setInterval(() => {
      const { envelope } = stamp(personId, "heartbeat", {});
      write(conn, frameOf(envelope));
    }, heartbeatMs);
    res.on("close", () => drop(conn, "closed"));
    res.on("error", e => {
      console.error(`[stream] req=${requestId} person=${personId} write failed: ${e instanceof Error ? e.message : e}`);
      drop(conn, "closed");
    });
    return conn;
  }

  /** Live connections (one per browser session) and the people they belong to. */
  function stats() {
    let live = 0;
    for (const p of people.values()) if (p.conns.size > 0) live += 1;
    return { connections: sessions.size, people: live };
  }

  /** Drops kept events past keepMs, and the entry of a person with nothing kept and no connection. */
  function sweep() {
    for (const [id, p] of people) {
      trim(p);
      if (p.events.length === 0 && p.conns.size === 0) people.delete(id);
    }
  }
  const sweeper = setInterval(sweep, sweepMs);
  sweeper.unref();

  /** Ends every connection and stops the timers (tests and shutdown). */
  function close() {
    clearInterval(sweeper);
    for (const conn of [...sessions.values()]) {
      drop(conn, "replaced");
    }
  }

  return { publish, connect, stats, sweep, close };
}
