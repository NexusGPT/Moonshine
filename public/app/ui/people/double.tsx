/* The same person twice, side by side: which value to keep on each line, then one person or two. */
import { Button } from "@astryxdesign/core/Button";
import { EmptyState } from "@astryxdesign/core/EmptyState";
import { Skeleton } from "@astryxdesign/core/Skeleton";
import type { App } from "../../../../src/screen-types.ts";
import { Icon, Press } from "../../_kit/react/kit.tsx";
import { Window } from "../../_kit/react/window.tsx";
import { APPBRAND } from "../words.ts";
import { DB, lookUp, pairs, settle, type Field } from "./doubles.ts";
import { Q, again, isReal } from "./members.ts";
import { openSheet } from "./state.ts";

const shut = () => openSheet(null);
const step = (by: number) => {
  Q.dup.i = Math.max(0, Q.dup.i + by);
  Q.dup.pick = {};
  again();
};

function Nothing({ K }: { K: App }) {
  const wait = isReal(K) && !DB.ok && (DB.look === "wait" || !DB.look),
    off = isReal(K) && !DB.ok && DB.look === "off";
  return (
    <Window
      title="Possible duplicates"
      width={560}
      onClose={shut}
      footer={
        <span className="ms-end">
          <Button variant="primary" label="Done" data-pp-shut="" onClick={shut} />
        </span>
      }
    >
      {DB.note ? <p>{DB.note}</p> : null}
      {wait ? (
        <div role="status" aria-label="Asking the CRM" className="pp-form">
          <Skeleton height={20} />
          <Skeleton height={20} index={1} />
        </div>
      ) : (
        <EmptyState
          icon={<Icon name={off ? "cloud-off" : "circle-check"} size={22} />}
          title={off ? "The CRM did not answer" : "No duplicates"}
          description={off ? DB.why : `Nobody in ${APPBRAND.name} looks like another person of the CRM.`}
          actions={off ? <Button label="Try again" data-pp-dretry="" onClick={() => lookUp(K)} /> : undefined}
        />
      )}
    </Window>
  );
}

function Line({ f }: { f: Field }) {
  const kept = Q.dup.pick[f.id] ?? f.keep;
  return (
    <tr>
      <th scope="row">{f.name}</th>
      {f.a === f.b ? (
        <td colSpan={2}>
          {f.a || "Not stated"} <small>the same on both</small>
        </td>
      ) : (
        (["a", "b"] as const).map(side => (
          <td key={side}>
            {f.pick ? (
              <Press
                label={`Keep ${f[side] || "nothing"} as ${f.name}`}
                className={`pp-pick ${kept === side ? "on" : ""}`}
                aria-pressed={kept === side}
                data-pp-pick={f.id}
                data-side={side}
                onClick={() => {
                  Q.dup.pick[f.id] = side;
                  again();
                }}
              >
                <Icon name={kept === side ? "circle-check" : "circle"} />
                <span>{f[side] || "Not stated"}</span>
              </Press>
            ) : (
              <span className={f[side] ? "" : "z"}>{f[side] || "Not stated"}</span>
            )}
          </td>
        ))
      )}
    </tr>
  );
}

export function Double({ K }: { K: App }) {
  const list = pairs(K),
    at = Math.min(Q.dup.i, list.length - 1),
    pair = list[at];
  if (!pair) return <Nothing K={K} />;
  return (
    <Window
      title="Possible duplicate"
      sub={
        <span className="num">
          Pair {at + 1} of {list.length}. {pair.sure}
          {pair.why.length ? `: ${pair.why.join(", ").toLowerCase()}` : ""}
        </span>
      }
      width={680}
      onClose={shut}
      footer={
        <>
          <Button variant="secondary" label="Not the same person" data-pp-dtwo="" onClick={() => settle(K, false)} />
          <span className="ms-end">
            {at ? <Button variant="ghost" label="Previous pair" data-pp-dnav="-1" onClick={() => step(-1)} /> : null}
            {at < list.length - 1 ? (
              <Button variant="ghost" label="Next pair" data-pp-dnav="1" onClick={() => step(1)} />
            ) : null}
            <Button variant="primary" label={pair.merge} data-pp-merge="" onClick={() => settle(K, true)} />
          </span>
        </>
      }
    >
      {DB.note ? <p>{DB.note}</p> : null}
      <table className="pp-pair">
        <thead>
          <tr>
            <td />
            <th scope="col">
              In {APPBRAND.name}
              <small>{pair.here}</small>
            </th>
            <th scope="col">
              {/CV/.test(pair.there) ? "The other record" : "In the CRM"}
              <small>{pair.there}</small>
            </th>
          </tr>
        </thead>
        <tbody>
          {pair.fields.map(f => (
            <Line key={f.id} f={f} />
          ))}
        </tbody>
      </table>
      <small>{pair.does}</small>
    </Window>
  );
}
