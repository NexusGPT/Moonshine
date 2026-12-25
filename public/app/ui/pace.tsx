/* A figure over the last weeks, drawn small: its bars, and which way it goes. */
import { Icon } from "../_kit/react/kit.tsx";
import { pace } from "./needs/angles.ts";

/** @param what what is counted, as a sentence starts: "People added"
 *  @param none what a quiet time is called: "Nobody added"
 *  @param sign what stands before a figure: a plus, unless nothing is added
 *  @param brief this week's figure alone, the words in the tip */
export function Weeks({
  by,
  what,
  none,
  sign,
  brief
}: {
  by: number[];
  what: string;
  none?: string;
  sign?: string;
  brief?: boolean;
}) {
  const p = pace(by, none, sign),
    top = Math.max(...by);
  if (!p) return null;
  return (
    <span className="ms-pace" data-tip={`${p.said}. ${what} in each of the last ${by.length} weeks`}>
      <span className="wks" aria-hidden="true">
        {by.map((v, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: always the same weeks, in this order
          <i key={i} style={{ "--v": v / top }} />
        ))}
      </span>
      <Icon name={p.icon} />
      {brief ? <span className={`num ${p.now ? "" : "z"}`}>{p.now}</span> : p.said}
    </span>
  );
}
