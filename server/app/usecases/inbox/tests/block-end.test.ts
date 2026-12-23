/* The end of a refused contact's block ("no" + noBlockMonths months) on the screens equals the send rule's end
   (contact-rule.ts addMonths, months added in UTC) to the second, also when the months cross a summer or winter
   time change. The reads run on a connection whose time zone has such changes, so a sum done in local time shows.
   Run: DATABASE_URL="postgres://app@127.0.0.1:54329/app_test" node --test server/app/usecases/inbox/tests/block-end.test.ts */
import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { scratch, addThread, addMessage, addPerson } from "./_harness.ts";
import { createDatabase } from "../../../db/index.ts";
import { addMonths, contactBlock, readInbox, readConversation, DEFAULT_LIMITS } from "../index.ts";

const LENA = "member-lena";
const LENA_MAIL = "conn-member-lena-out";
const ZONE = "Europe/Paris";
const Z = ms => new Date(ms).toISOString().replace(/\.\d{3}Z$/, "Z");

describe("inbox block end: the screens and the send rule give one instant", () => {
  let s;
  let local;
  let n = 0;
  before(async () => {
    s = await scratch();
    const u = new URL(String(process.env.DATABASE_URL));
    u.pathname = `/${s.name}`;
    u.searchParams.set("options", `-c timezone=${ZONE}`);
    local = createDatabase({ connectionString: u.toString(), applicationName: "app-inbox-block-end" });
  });
  after(async () => {
    if (local) await local.close();
    if (s) assert.equal(await s.drop(), 0, "0 scratch databases left");
  });

  /** A refused thread of a new invented person whose last incoming message (the "no") is at `noAt`. */
  async function refusedAt(noAt) {
    n += 1;
    const person = `person-zz-blk-${n}`,
      thread = `thr-zz-blk-${n}`;
    await addPerson(s.db, person, "Invented", `Blockcase${n}`);
    await addThread(s.db, { id: thread, connectionId: LENA_MAIL, personId: person, owner: LENA, status: "refused" });
    await addMessage(s.db, {
      id: `m-zz-blk-${n}-out`,
      threadId: thread,
      connectionId: LENA_MAIL,
      direction: "out",
      at: Z(Date.parse(noAt) - 3 * 86_400_000)
    });
    await addMessage(s.db, {
      id: `m-zz-blk-${n}-in`,
      threadId: thread,
      connectionId: LENA_MAIL,
      direction: "in",
      at: noAt,
      text: "No thank you."
    });
    return { person, thread };
  }

  it("24 dates over 2027 (the 1st and the 16th of each month, 09:00Z), read in a zone with time changes: the conversation and the inbox pane end where the send rule ends", async () => {
    assert.equal(
      (await local.query("show timezone")).rows[0].TimeZone ??
        (await local.query("select current_setting('timezone') as z")).rows[0].z,
      ZONE
    );
    const differ: string[] = [];
    for (let m = 0; m < 12; m++) {
      for (const d of [1, 16]) {
        const noAt = Z(Date.UTC(2027, m, d, 9));
        const now = Z(Date.UTC(2027, m, d + 1, 9));
        const want = addMonths(noAt, DEFAULT_LIMITS.noBlockMonths);
        const { person, thread } = await refusedAt(noAt);
        const rule = (await contactBlock(local, { personId: person, now, limits: DEFAULT_LIMITS })).blockedUntil;
        const conv = (
          await readConversation({ db: local }, { memberId: LENA, now, limits: DEFAULT_LIMITS, personId: person })
        ).contact.blockedUntil;
        const pane = (
          await readInbox(
            { db: local },
            { memberId: LENA, now, limits: DEFAULT_LIMITS, threadId: thread, applicationId: null }
          )
        ).openThread?.contact.blockedUntil;
        if (rule !== want || conv !== want || pane !== want)
          differ.push(`${noAt}: rule ${want}, send check ${rule}, conversation ${conv}, inbox ${pane}`);
      }
    }
    assert.equal(n, 24);
    assert.deepEqual(differ, [], "dates where a screen and the rule disagree");
  });
});
