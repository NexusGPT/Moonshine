/* Who the side bar says is at work. */
import type { App } from "../../../../src/screen-types.ts";
import { O01ME } from "../data.ts";
import { APPWORDS } from "../words.ts";

/** The name and the line under it. Signed in, both come from the sign-in and the team's answer; never a name of the sample. */
export function who(K: Pick<App, "H" | "T">, real: boolean) {
  const M = O01ME,
    role = APPWORDS.role("recruiter");
  if (!M && !real) return { name: K.H.member, sub: `${role} · ${K.T.name} team` };
  return {
    name: String(M?.name || "").trim() || "Signed-in person",
    sub: M?.team
      ? `${M.role || role} · ${M.team}${/\bteam$/i.test(M.team) ? "" : " team"}`
      : M?.role
        ? `${M.role} · No team yet`
        : "No team yet"
  };
}
