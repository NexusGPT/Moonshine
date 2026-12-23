/* The reads the app's files used to make with a synchronous request, which froze the page while it waited. main.ts
   makes them first, with fetch, and awaits them before it starts the files, so a file's start(), and a call it makes
   later, finds the answer at once. An answer has the shape the files read: { status, responseText }. */
const answers = new Map();

/** Reads an address once, with the session. A request that fails answers status 0, as the old request's error did. */
export async function readAhead(url: string) {
  if (!answers.has(url))
    answers.set(
      url,
      await fetch(url, { credentials: "same-origin" }).then(
        async r => ({ status: r.status, responseText: await r.text() }),
        () => ({ status: 0, responseText: "" })
      )
    );
  return answers.get(url);
}

/** The answer main.ts read for an address; status 0 when nothing read it. */
export const answerOf = (url: string) => answers.get(url) ?? { status: 0, responseText: "" };
