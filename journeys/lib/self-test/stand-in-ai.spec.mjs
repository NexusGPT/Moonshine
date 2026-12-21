/* Self-test of the runner part L4, app.standIn.ai(): a local AI provider on 127.0.0.1 that speaks the common
   chat interface (POST /v1/chat/completions) and answers from fixed invented answers. Must PASS. */

import { test, expect, step } from "../journey.mjs";

const KEY = "invented-key-SELF-ai01";
const BLOCKED = [4045, 6000, 6665, 6666, 6667, 6668, 6669];

test("self-test L4: a stand-in AI provider", async ({ app }) => {
  let ai;
  await step("SELF#1", "the runner offers app.standIn.ai", async () => {
    expect(typeof app.standIn?.ai, "self-test L4: app.standIn.ai is a function").toBe("function");
    ai = await app.standIn.ai({
      key: KEY,
      model: "invented-model-self",
      answers: { "write-keywords": { keywords: ["invented keyword one", "invented keyword two"] } }
    });
    const u = new URL(ai.url);
    expect(u.hostname, "self-test L4: the stand-in listens on 127.0.0.1").toBe("127.0.0.1");
    expect(BLOCKED.includes(Number(u.port)), "self-test L4: the port is not on the browsers' blocked list").toBe(false);
    expect(ai.model, "self-test L4: the stand-in names its model").toBe("invented-model-self");
    expect(ai.calls(), "self-test L4: no call before the first request").toEqual([]);
  });
  const ask = (key, step2) =>
    fetch(`${ai.url}/v1/chat/completions`, {
      method: "POST",
      headers: { "content-type": "application/json", ...(key ? { authorization: `Bearer ${key}` } : {}) },
      body: JSON.stringify({
        model: "invented-model-self",
        messages: [
          { role: "system", content: `AI step ${step2}` },
          { role: "user", content: '{"text":"invented job text"}' }
        ]
      })
    });
  await step("SELF#2", "answers the chat request of a step with its invented answer", async () => {
    const res = await ask(KEY, "write-keywords");
    expect(res.status, "self-test L4: the chat request with the key is answered").toBe(200);
    const body = await res.json();
    expect(body.object, "self-test L4: the answer has the common chat shape").toBe("chat.completion");
    expect(
      JSON.parse(body.choices[0].message.content),
      "self-test L4: the content is the invented answer of the step"
    ).toEqual({ keywords: ["invented keyword one", "invented keyword two"] });
  });
  await step("SELF#3", "refuses a request without the key and a step it has no answer for", async () => {
    expect((await ask(null, "write-keywords")).status, "self-test L4: no key, refused").toBe(401);
    expect((await ask("invented-key-SELF-wrong", "write-keywords")).status, "self-test L4: a wrong key, refused").toBe(
      401
    );
    expect((await ask(KEY, "read-reply")).status, "self-test L4: a step with no invented answer, not found").toBe(404);
  });
  await step("SELF#4", "lists what it was asked, without the key", async () => {
    const calls = ai.calls();
    expect(
      calls.map(c => [c.step, c.status]),
      "self-test L4: the four requests, in order"
    ).toEqual([
      ["write-keywords", 200],
      ["write-keywords", 401],
      ["write-keywords", 401],
      ["read-reply", 404]
    ]);
    expect(JSON.stringify(calls).includes(KEY), "self-test L4: the journal of the stand-in never holds the key").toBe(
      false
    );
  });
});
