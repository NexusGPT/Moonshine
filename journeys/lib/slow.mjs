/* A journey as on a slow machine (runner switches, read from the environment):

     JOURNEYS_CPU_SLOW=<rate>        every page of the test's browser contexts runs with its CPU slowed <rate> times
                                     (the browser's own throttling, Emulation.setCPUThrottlingRate; 6 is a slow laptop)
     JOURNEYS_SAVE_DELAY_MS=<ms>     the answer of every page document write (PUT /api/v3/state/...) is held back <ms>

   slowContext(context, env) applies both to the pages a context holds and to every page it opens later. Without the
   switches it does nothing. The throttling needs Chromium (a CDP session); another browser is left as it is. */

const rateOf = env => {
  const n = Number(env.JOURNEYS_CPU_SLOW);
  return Number.isFinite(n) && n > 1 ? n : 0;
};
const delayOf = env => {
  const n = Number(env.JOURNEYS_SAVE_DELAY_MS);
  return Number.isFinite(n) && n > 0 ? n : 0;
};

/** The switches in one line for the run's log, or "" when none is set. */
export function slowLine(env = process.env) {
  const r = rateOf(env),
    d = delayOf(env);
  return [r ? `CPU ${r} times slower` : "", d ? `page document writes answered ${d} ms later` : ""]
    .filter(Boolean)
    .join(", ");
}

async function throttle(page, rate) {
  try {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Emulation.setCPUThrottlingRate", { rate });
  } catch {
    /* not Chromium, or the page closed meanwhile */
  }
}

const done = new WeakSet();
export async function slowContext(context, env = process.env) {
  const rate = rateOf(env),
    delay = delayOf(env);
  if (!context || done.has(context) || (!rate && !delay)) return;
  done.add(context);
  if (delay) {
    await context.route(
      u => /\/api\/v3\/state\//.test(u.pathname),
      async route => {
        if (route.request().method() !== "PUT") return route.fallback();
        const res = await route.fetch().catch(() => null);
        if (!res) return route.abort().catch(() => {});
        await new Promise(r => setTimeout(r, delay));
        return route.fulfill({ response: res }).catch(() => {});
      }
    );
  }
  if (rate) {
    context.on("page", page => {
      throttle(page, rate);
    });
    await Promise.all(context.pages().map(page => throttle(page, rate)));
  }
}
