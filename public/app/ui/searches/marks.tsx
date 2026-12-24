/* The marks of a person that the list, the panel and the first page share: the score, and what the CRM says of their time. */
import type { App, Person, SearchRec } from "../../../../src/screen-types.ts";
import { Html, Icon, Press } from "../../_kit/react/kit.tsx";
import { openPanel } from "./score.ts";
import { data, sc } from "./base.ts";
import { isOut } from "./rows.ts";

/** the score in its ring; with no confirmed criteria, a dashed ring that opens them */
export function Ring({ K, p, size, of: S }: { K: App; p: Person; size: number; of?: SearchRec }) {
  const v = sc(K, p),
    out = isOut(K, p);
  if (v == null && S && !data(K).critOK())
    return (
      <Press
        label="Not scored yet: set the criteria"
        className="srs-ring0"
        style={{ "--s": `${size}px` }}
        data-tip="Not scored yet: set the criteria"
        data-noscore=""
        data-sr-setcrit=""
        onClick={() => openPanel(K, S)}
      >
        <Icon name="scale" size={12} />
      </Press>
    );
  return (
    <span
      className={out ? "srs-out" : ""}
      data-tip={
        out
          ? "Out of the list: fails a must-have"
          : v != null && p.pdl
            ? "Read by the AI on the criteria of this need"
            : undefined
      }
    >
      <Html html={v != null && p.pdl ? K.ring(p, size) : data(K).ringOf(p, size)} />
    </span>
  );
}

/** when the CRM says the person is free; a date gone by says so */
export function Free({ p }: { p: Person }) {
  const at = p.bo?.availability;
  if (!at) return null;
  const day = String(at).slice(0, 10),
    t = Date.parse(day),
    later = Number.isFinite(t) && t > Date.now(),
    words = later
      ? `Free on ${new Date(t).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}`
      : "Available now";
  return (
    <>
      <span data-avail={day} data-tip={`Availability in the CRM: ${day}`}>
        {words}
      </span>
      {p.bo?.overdue ? (
        <small
          className="w"
          data-date-passed=""
          data-tip="Their availability date in the CRM is past. The CRM may not be up to date."
        >
          date passed
        </small>
      ) : null}
    </>
  );
}
