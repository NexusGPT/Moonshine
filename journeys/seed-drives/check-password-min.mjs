// MS_BASE=http://127.0.0.1:<port> node check-password-min.mjs
// The password minimum on the server: a 9-character password sent straight to the sign-up address is refused. The Welcome page asks
// for 10 characters; the server must refuse fewer even when no page is in the way. On a server with an EMPTY database (the first
// account is open on this machine). Invented person, reserved .example address. One line: OK or BAD, then RESULT.
// Waiting on the hardening merge (the sign-in's builder sets 10 on the server): red until then, by design; never weaken it.
import "./lib/env.mjs";
const BASE = (process.env.MS_BASE || "http://127.0.0.1:5710").replace(/\/$/, "");
let r = null,
  body = "";
try {
  r = await fetch(BASE + "/api/auth/sign-up/email", {
    method: "POST",
    headers: { "content-type": "application/json", origin: BASE },
    body: JSON.stringify({ name: "Tobiah Quellmar", email: "tobiah.quellmar@agency.example", password: "nine-char" })
  });
  body = (await r.text()).slice(0, 200);
} catch (e) {
  body = "no answer: " + String(e).slice(0, 120);
}
const refused = !!r && r.status >= 400 && r.status < 500 && r.status !== 429;
console.log(
  (refused ? "OK  " : "BAD ") +
    "a 9-character password sent to /api/auth/sign-up/email is refused -> status " +
    (r ? r.status : "none") +
    " " +
    body
);
console.log(
  "RESULT " +
    (refused ? "all checks OK" : "1 check BAD (waiting on the hardening merge: the server's minimum becomes 10)")
);
process.exit(refused ? 0 : 1);
