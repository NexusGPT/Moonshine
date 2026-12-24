/* One connector on its row: what it does, the service behind it, its state and the one thing to do next, which opens the
   connector's own window; the copy of a CRM is under its row. */
import { useEffect } from "react";
import { Badge } from "@astryxdesign/core/Badge";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Icon } from "../../_kit/react/kit.tsx";
import type { Logo } from "../connector-row.ts";
import { CONN, type Card } from "../screen-connections.ts";
import { COPY, copyNow, readCopy } from "./copy.ts";
import { connect, leave, stopUsing } from "./run.ts";

const { N, CHOICES } = CONN;

const Mark = ({ box, paths = [] }: Logo) => (
  <svg className="o01cx-logo" viewBox={box} aria-hidden="true">
    {paths.map(([fill, d]) => (
      <path key={d} fill={fill} d={d} />
    ))}
  </svg>
);

/** The way out of a service that does not work: a click says what comes back, a second one does it. */
function Leave({ c }: { c: Card }) {
  const words = CHOICES.leave(c.kind),
    asked = N.leaving?.kind === c.kind ? N.leaving : null;
  if (!words) return null;
  if (!asked)
    return (
      <Button size="sm" variant="ghost" label="Stop using it" onClick={() => leave(c.kind)} data-cx-leave={c.kind} />
    );
  return (
    <div className="o01cx-key">
      <small>{words}</small>
      <Button
        size="sm"
        variant="secondary"
        label="Stop using it"
        onClick={() => stopUsing(c.kind)}
        data-cx-leave-yes={c.kind}
      />
      <Button size="sm" variant="ghost" label="Keep it" onClick={() => leave(null)} data-cx-stay="" />
      {asked.problem ? (
        <p role="alert" className="o01cx-no">
          {asked.problem}
        </p>
      ) : null}
    </div>
  );
}

export function Row({ c }: { c: Card }) {
  const r = CONN.rowOf(c),
    k = CONN.keyOf(c),
    off = c.state === "switched off",
    says = [r.why, N.says[k]].filter(Boolean),
    copies = c.kind === "crm" && c.state === "connected" && !CONN.isSample(c) && c.can.includes("test");
  return (
    // biome-ignore lint/a11y/useSemanticElements: a connector and its controls are one group, not a set of form fields
    <div role="group" data-cx-tile={k} data-state={c.state} aria-label={`${r.name}: ${r.state}`}>
      {/* the whole line takes the click, its button takes the keyboard */}
      {/* biome-ignore lint/a11y/noStaticElementInteractions lint/a11y/useKeyWithClickEvents: the button on the line does the same */}
      <div
        className="o01cx-top o01cx-row"
        data-open={r.action ? "" : undefined}
        onClick={() => r.action && !N.busy[k] && connect(c)}
      >
        {c.logo && !off ? <Mark {...c.logo} /> : <Icon name={r.icon} size={16} />}
        <b>{r.name}</b>
        <small>
          {off ? "" : <span className="o01cx-by">{c.label || c.name}</span>} {r.does}
        </small>
        <Badge variant={r.tone} label={N.busy[k] ? "Testing" : r.state} />
        <span className="o01cx-do">
          {r.fixed ? <small>Set on the server</small> : null}
          {r.action ? (
            <Button
              size="sm"
              variant={r.action === "Change" || off ? "ghost" : "secondary"}
              label={r.action}
              aria-label={`${r.action}: ${r.name}`}
              isDisabled={N.busy[k]}
              data-cx-open={k}
            />
          ) : null}
        </span>
      </div>
      {says.length || r.broken || copies ? (
        <div className="o01cx-body">
          {says.map(t => (
            <p key={t} role="status">
              {t}
            </p>
          ))}
          {r.broken ? <Leave c={c} /> : null}
          {copies ? <Copy /> : null}
        </div>
      ) : null}
    </div>
  );
}

/** the last copy of the CRM into the app: one line for each kind of record */
function Copy() {
  useEffect(readCopy, []);
  const { rows, line, busy } = COPY,
    ran = rows.some(r => r.read != null),
    n = (v?: number) => (v == null ? "" : v.toLocaleString("en"));
  return (
    <div className="o01cx-copy">
      <div className="o01cx-key">
        <Button
          variant="secondary"
          label="Copy now"
          icon={<Icon name="refresh-cw" />}
          isLoading={busy}
          onClick={copyNow}
          data-cx-copy=""
        />
        <small role="status" data-cx-copied="">
          {line}
        </small>
      </div>
      {rows.length ? (
        <table className="ms-table" data-cx-copy-counts="">
          <thead>
            <tr>
              <th>Records</th>
              {busy ? null : <th className="r">In the copy</th>}
              {ran
                ? ["Read", "Written", "Failed"].map(h => (
                    <th key={h} className="r">
                      {h}
                    </th>
                  ))
                : null}
            </tr>
          </thead>
          <tbody>
            {rows.map(r => (
              <tr key={r.of}>
                <td>{r.of[0].toUpperCase() + r.of.slice(1)}</td>
                {busy ? null : <td className="r num">{n(r.held)}</td>}
                {ran ? (
                  <>
                    <td className="r num" data-n="read">
                      {n(r.read)}
                    </td>
                    <td className="r num" data-n="written">
                      {n(r.written)}
                    </td>
                    <td className={`r num ${r.failed ? "w" : "z"}`} data-n="failed">
                      {n(r.failed)}
                    </td>
                  </>
                ) : null}
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
    </div>
  );
}

/** a read that failed, with the button that asks again */
export const Failed = ({
  title,
  again,
  ...rest
}: {
  title: string;
  again?: () => void;
  "data-cx-me-again"?: string;
}) => (
  <Banner
    status="error"
    title={title}
    endContent={again ? <Button size="sm" variant="secondary" label="Try again" onClick={again} {...rest} /> : null}
  />
);
