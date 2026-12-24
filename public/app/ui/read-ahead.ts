/* The reads the app's files used to make with a synchronous request, which froze the page while it waited. main.ts
   makes them first, with fetch, and awaits them before it starts the files, so a file's start(), and a call it makes
   later, finds the answer at once. An answer has the shape the files read: { status, responseText }. */

/** What is set up on this installation ("Get set up" on Home, setup-card.ts). */
export const SETUP_URL = "/api/v3/setup";

type Answer = { status: number; responseText: string };
const answers = new Map();

/** Asks an address, with the session. A request that fails answers status 0, as the old request's error did. */
const ask = (url: string): Promise<Answer> =>
  fetch(url, { credentials: "same-origin" }).then(
    async r => ({ status: r.status, responseText: await r.text() }),
    () => ({ status: 0, responseText: "" })
  );

/** Reads an address once. */
export async function readAhead(url: string) {
  const answer = answers.get(url) ?? (await ask(url));
  answers.set(url, answer);
  return answer;
}

/** Reads an address again and keeps the new answer for answerOf. One that could not be read leaves the answer there was. */
export async function readAnew(url: string): Promise<Answer> {
  const answer = await ask(url);
  if (answer.status === 200) answers.set(url, answer);
  return answer;
}

/** The answer main.ts read for an address; status 0 when nothing read it. */
export const answerOf = (url: string) => answers.get(url) ?? { status: 0, responseText: "" };
