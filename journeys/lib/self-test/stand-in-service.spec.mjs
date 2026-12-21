/* Self-test of the runner part L5, app.standIn.service(kind, options): local outside services on 127.0.0.1
   with invented records only: a CRM that answers only with its key, a messaging account that can be told to
   stop and start. Must PASS. */

import { test, expect, step } from "../journey.mjs";

const KEY = "invented-key-SELF-crm1";
const PEOPLE = [
  { id: "s1", name: "Ines Vandaal", email: "ines.vandaal@example.com" },
  { id: "s2", name: "Quillon Varga", email: "quillon.varga@example.com" }
];

const reach = async (url, init) => {
  try {
    const r = await fetch(url, { ...init, signal: AbortSignal.timeout(3000) });
    return r.status;
  } catch {
    return "no answer";
  }
};

test("self-test L5: stand-in outside services", async ({ app }) => {
  let crm;
  let msg;
  await step("SELF#1", "the runner offers app.standIn.service", async () => {
    expect(typeof app.standIn?.service, "self-test L5: app.standIn.service is a function").toBe("function");
  });
  await step("SELF#2", "a CRM stand-in answers its people only with its key", async () => {
    crm = await app.standIn.service("crm", { key: KEY, people: PEOPLE });
    expect(new URL(crm.url).hostname, "self-test L5: the CRM stand-in listens on 127.0.0.1").toBe("127.0.0.1");
    expect(await reach(`${crm.url}/people`), "self-test L5: no key, refused").toBe(401);
    const res = await fetch(`${crm.url}/people`, { headers: { authorization: KEY } });
    expect(res.status, "self-test L5: with its key, answered").toBe(200);
    expect(
      (await res.json()).items.map(p => p.name),
      "self-test L5: the invented people given"
    ).toEqual(PEOPLE.map(p => p.name));
    const bearer = await fetch(`${crm.url}/people/s2`, { headers: { authorization: `Bearer ${KEY}` } });
    expect((await bearer.json()).name, "self-test L5: one person by id, key as a bearer").toBe("Quillon Varga");
    expect(
      crm.calls().map(c => c.status),
      "self-test L5: the CRM stand-in lists what it was asked"
    ).toEqual([401, 200, 200]);
    expect(JSON.stringify(crm.calls()).includes(KEY), "self-test L5: the list never holds the key").toBe(false);
  });
  await step("SELF#3", "a messaging stand-in can be told to stop and start, on the same address", async () => {
    msg = await app.standIn.service("messaging", {});
    expect(await reach(`${msg.url}/status`), "self-test L5: the messaging account answers").toBe(200);
    await msg.stop();
    expect(await reach(`${msg.url}/status`), "self-test L5: stopped, it does not answer").toBe("no answer");
    const same = await app.standIn.service("messaging", {});
    expect(same.url, "self-test L5: the same kind in the same test is the same stand-in").toBe(msg.url);
    await same.start();
    expect(await reach(`${msg.url}/status`), "self-test L5: started again, it answers").toBe(200);
    const sent = await fetch(`${msg.url}/messages`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ to: "ines.vandaal@example.com", text: "invented message" })
    });
    expect(sent.status, "self-test L5: a send is accepted").toBe(200);
    expect(msg.calls().filter(c => c.path === "/messages").length, "self-test L5: the send is listed").toBe(1);
  });
  await step("SELF#4", "an unknown kind is refused with the kinds it has", async () => {
    let said = "";
    try {
      await app.standIn.service("invented-kind", {});
    } catch (e) {
      said = String(e.message);
    }
    expect(said, "self-test L5: an unknown kind is named in the refusal").toMatch(/invented-kind.*crm.*messaging/);
  });
});
