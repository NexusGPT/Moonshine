/* The needs of a client as one list: the requests of the CRM and the needs of the app, each request beside the need made from it. */
import type { Need } from "../../../../src/screen-types.ts";
import { O01NEEDSHUT } from "../data.ts";
import { APPBRAND } from "../words.ts";
import { short } from "./days.ts";
import { same, teamSaid } from "./record.ts";
import type { Outcomes, Request, Visit } from "./types.ts";

export type NeedLine = {
  key: string;
  title: string;
  team: string;
  /** the dates and where it is kept */
  said: string;
  open: boolean;
  /** a closed request: won or lost */
  won?: boolean;
  request?: Request;
  need?: Need;
};

const shut = (n: Need | undefined) => !!n && O01NEEDSHUT.shut(n);
export function needLines(v: Visit): NeedLine[] {
  const from = v.rec.needs.map((r): NeedLine => {
      const need = v.needs.find(n => same(n, r)),
        closed = r.closed || r.end;
      return {
        key: r.id,
        title: r.title,
        team: teamSaid(r.team),
        open: r.open && !shut(need),
        won: r.open ? undefined : r.state?.code === 1,
        request: r,
        need,
        said: !r.open
          ? closed
            ? `closed ${short(closed)}`
            : ""
          : shut(need)
            ? "still open in the CRM"
            : [
                r.received && `opened ${short(r.received)}`,
                r.answerDue && `answer due ${short(r.answerDue)}`,
                !need && "in the CRM only"
              ]
                .filter(Boolean)
                .join(" · ")
      };
    }),
    held = new Set(from.map(l => l.need)),
    made = v.needs
      .filter(n => !held.has(n))
      .map(
        (n): NeedLine => ({
          key: `need:${v.X.needs.indexOf(n)}`,
          title: n.need,
          team: teamSaid(n.clientTeam),
          open: !shut(n),
          need: n,
          said: `made in ${APPBRAND.name}`
        })
      );
  return [...from, ...made].sort((a, b) => Number(b.open) - Number(a.open));
}
/** "2 won, 1 lost, 1 closed in <the app>" */
export function pastSaid(lines: NeedLine[]) {
  const past = lines.filter(l => !l.open),
    won = past.filter(l => l.won).length,
    lost = past.filter(l => l.won === false).length,
    here = past.length - won - lost;
  return [won && `${won} won`, lost && `${lost} lost`, here && `${here} closed in ${APPBRAND.name}`]
    .filter(Boolean)
    .join(", ");
}

/** the steps of a proposal in the CRM, by its own names */
export const STEPS = ["Proposed", "CF Sent", "QM", "GO"];
/** how many proposals came to each step or further */
export function reached(o: Outcomes | null | undefined) {
  const n = (k: string) => o?.[k] ?? 0,
    go = n("go"),
    met = go + n("meeting"),
    sent = met + n("sent") + n("declined-client");
  return [sent + n("idea") + n("declined-person"), sent, met, go];
}
