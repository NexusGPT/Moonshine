/* Self-test of the runner part L9, app.journal?.calls(kind): the outside calls the server made through its
   connectors since the test began, for one connector kind. The part appears only when the running server offers
   the test opening (MOONSHINE_TEST_HOOKS=1, set by the runner only; see the head of journeys/lib/parts.ts).
   Without that opening in the server this spec is RED at SELF#1 and SELF#4.
   The call made: GET /api/v3/boot/app asks the messaging connector for its channels and the CRM connector for its
   views (server/app/routes/v3/boot.ts). Those two only describe the connector: the server journals them as
   outside: false, and app.journal?.calls lists only outside calls (a send, a search), so it lists neither.
   No route of today's server makes an outside call, so a listed outside call is not shown by this self-test. */

import { test, expect, step } from "../journey.ts";

const raw = async (app, kind, since = 0) =>
  (await (await fetch(`${app.url}/api/test-hooks/journal?kind=${kind}&since=${since}`)).json()).calls;

test("self-test L9: the journal of the server's outside calls", async ({ app, page }) => {
  await step("SELF#1", "the runner offers app.journal?.calls", async () => {
    expect(
      typeof app.journal?.calls,
      "self-test L9: app.journal?.calls is a function (needs the server's test opening)"
    ).toBe("function");
  });
  /* The settings part (GET /api/v3/boot/app) asks the connectors to describe themselves. How often is the server's
     choice (a server may keep the answer for a while), so this step asks only what the journal holds after a signed-in
     request: at least one CRM "views" and one messaging "channels" entry since the run's server started, both
     describing (outside: false), and no outside call listed by calls(). */
  await step(
    "SELF#2",
    "a signed-in request for the settings part: the journal holds the describing calls by kind; calls() lists only the outside ones",
    async () => {
      await app.signIn(page, "R1");
      const res = await page.request.get(`${app.url}/api/v3/boot/app`);
      expect(res.status(), "self-test L9: the settings part answers the signed-in person").toBe(200);
      const msg = await raw(app, "messaging");
      const crm = await raw(app, "crm");
      expect(
        msg.some(c => c.fn === "channels" && c.outside === false),
        "self-test L9: the journal holds a messaging channels call, describing"
      ).toBe(true);
      expect(
        crm.some(c => c.fn === "views" && c.outside === false),
        "self-test L9: the journal holds a CRM views call, describing"
      ).toBe(true);
      expect(
        [...msg, ...crm].every(c => c.kind === "messaging" || c.kind === "crm"),
        "self-test L9: one kind per answer"
      ).toBe(true);
      expect(await app.journal?.calls("messaging"), "self-test L9: no outside messaging call (no send)").toEqual([]);
    }
  );
  await step("SELF#3", "a kind with no call answers an empty list", async () => {
    expect(await app.journal?.calls("people-search"), "self-test L9: no people-search call").toEqual([]);
  });
});

/* Only where the server answers the settings part without a session with no "crm" key (a server that makes no
   connector call for a caller with no session): three such requests add no journal entry. Elsewhere this test is
   skipped, saying why; JOURNAL_FORCE_NO_SESSION_CHECK=1 runs it anyway (to see it red on a server that still calls). */
test("self-test L9: with no session, the settings part makes no connector call", async ({ app }) => {
  const open = await (await fetch(`${app.url}/api/v3/boot/app`)).json();
  test.skip(
    open && "crm" in open && process.env.JOURNAL_FORCE_NO_SESSION_CHECK !== "1",
    "this server answers a crm key without a session (it calls the connectors for anyone)"
  );
  await step("SELF#5", "three requests with no session add no CRM or messaging call to the journal", async () => {
    const before = (await (await fetch(`${app.url}/api/test-hooks/journal`)).json()).seq;
    for (let i = 0; i < 3; i += 1) await fetch(`${app.url}/api/v3/boot/app`);
    const added = (await (await fetch(`${app.url}/api/test-hooks/journal?since=${before}`)).json()).calls;
    // what the three requests did add (the door reads the sign-in connector's session of each request): printed, not asserted
    console.log(
      `journal entries added by three requests with no session: ${JSON.stringify(added.map(c => `${c.kind}.${c.fn}`))}`
    );
    expect(
      added.filter(c => c.kind === "crm" || c.kind === "messaging").map(c => `${c.kind}.${c.fn}`),
      "self-test L9: no CRM or messaging call for a caller with no session"
    ).toEqual([]);
  });
});

test("self-test L9: the calls of the test before are not listed", async ({ app }) => {
  await step("SELF#4", "starts after every call the test before made", async () => {
    expect(
      typeof app.journal?.calls,
      "self-test L9: app.journal?.calls is a function (needs the server's test opening)"
    ).toBe("function");
    const all = await raw(app, "messaging");
    expect(all.length, "self-test L9: the server's journal holds the call of the test before").toBeGreaterThan(0);
    expect(
      Math.max(...all.map(c => c.seq)),
      "self-test L9: this test's journal starts after the last call before it"
    ).toBeLessThanOrEqual(app.journal?.since ?? -1);
    expect(
      await raw(app, "messaging", app.journal?.since),
      "self-test L9: since this test began, no messaging call"
    ).toEqual([]);
  });
});
