/* The demo: the app with invented data that lives in the browser alone (?nostore=1, store.ts OFF). Nothing of it reaches the
   database. */
import { AppStore } from "./store.ts";

const APP_URL = "/app/ui/index.html";
export const DEMO_URL = `${APP_URL}?nostore=1`;
export const inDemo = () => AppStore?.off === true;

/** Whether a request of the demo may leave: reads of the page's own settings, and the sign-out. */
export const demoSends = (method: string, url: string) =>
  /^(get|head)$/i.test(method) || new URL(url, "http://demo.invalid").pathname === "/api/auth/sign-out";
/** One gate for every screen: in the demo no request writes, asks an AI or a paid service, whatever connector this installation has. */
export function keepDemoLocal() {
  if (!inDemo()) return;
  const send = window.fetch;
  const fetch: typeof send = (to, init) => {
    const url = to instanceof Request ? to.url : String(to),
      method = init?.method ?? (to instanceof Request ? to.method : "GET");
    return demoSends(method, url) ? send(to, init) : Promise.reject(new Error("the demo sends nothing"));
  };
  Object.assign(window, { fetch });
}
/** The line above every screen of the demo, with the way out. */
export function demoLine() {
  if (!inDemo()) return;
  const line = document.createElement("p"),
    says = document.createElement("span"),
    leave = document.createElement("a");
  line.className = "demo-line";
  line.dataset.demo = "";
  says.textContent = "Demo: invented data, nothing is saved.";
  leave.textContent = "Leave the demo";
  leave.href = APP_URL;
  line.append(says, leave);
  document.querySelector(".main")?.prepend(line);
}
