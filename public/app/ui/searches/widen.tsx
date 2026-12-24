/* One more search of every match, from something its people share: a company, a school, a place, a title. One click runs one search. */
import { Button } from "@astryxdesign/core/Button";
import { DropdownMenu } from "@astryxdesign/core/DropdownMenu";
import type { App, SearchRec } from "../../../../src/screen-types.ts";
import { Icon } from "../../_kit/react/kit.tsx";
import { R } from "./base.ts";
import { widenBy } from "./people-moves.ts";
import { shortName } from "./person.ts";
import { actsOf, WK, wdOf, wkey } from "./widen.ts";

const FIRST = 6;
type Act = { kind: string; value: string; label?: string };

export function Widen({ K, S }: { K: App; S: SearchRec }) {
  const runs = wdOf(S).runs,
    /* a similar search on its way is no act of the list: it is added for as long as it runs */
    going = [...R.wdRun]
      .filter(k => k.startsWith("similar|"))
      .map((k): Act => {
        const name = R.wdSim[k] || k.slice(8);
        return { kind: "similar", value: name, label: `Similar to ${shortName({ name })}` };
      }),
    done = runs.toReversed().map((r): Act => ({ kind: r.kind ?? "", value: r.value ?? "", label: r.label })),
    seen = new Set<string>(),
    all: Act[] = [...going, ...done, ...actsOf(S).map((a): Act => a)].filter(a => {
      const k = wkey(a.kind, a.value);
      return !seen.has(k) && seen.add(k);
    }),
    first = Math.max(FIRST, going.length + done.length),
    rest = all.slice(first);
  if (!all.length) return null;
  const stands = (a: Act) => {
    const k = wkey(a.kind, a.value),
      ran = runs.findLast(r => wkey(r.kind, r.value) === k);
    return R.wdRun.has(k) ? "searching" : ran ? (ran.fresh ? `+${ran.fresh}` : "0 new") : "";
  };
  return (
    <section className="srs-widen" data-wd-row="">
      <b>Widen</b>
      {all.slice(0, first).map(a => {
        const at = stands(a),
          [icon, name] = WK[a.kind] ?? ["search", a.kind];
        return (
          <Button
            key={wkey(a.kind, a.value)}
            size="sm"
            variant="secondary"
            label={a.label || a.value}
            icon={<Icon name={icon} />}
            endContent={at ? <small className="num">{at}</small> : undefined}
            isDisabled={!!at}
            data-tip={at ? `${name}: ${at}` : `${name}: one search of every match`}
            data-wd-w={a.value}
            data-kind={a.kind}
            onClick={() => widenBy(K, a.kind, a.value)}
          />
        );
      })}
      {rest.length ? (
        <DropdownMenu
          button={{ size: "sm", variant: "ghost", label: `${rest.length} more`, "data-wd-more": "" }}
          items={rest.map(a => ({
            label: (
              <span data-wd-w={a.value} data-kind={a.kind}>
                {a.value}
              </span>
            ),
            icon: <Icon name={(WK[a.kind] ?? ["search"])[0]} />,
            onClick: () => widenBy(K, a.kind, a.value)
          }))}
        />
      ) : null}
      <small>One click, one search of every match</small>
    </section>
  );
}
