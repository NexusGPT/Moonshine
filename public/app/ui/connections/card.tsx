/* One connector: what it waits for, the service picked for it, its key with Test and Connect, and the copy of a CRM. */
import { useEffect, useState } from "react";
import { Badge } from "@astryxdesign/core/Badge";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Selector } from "@astryxdesign/core/Selector";
import { TextInput } from "@astryxdesign/core/TextInput";
import { Icon } from "../../_kit/react/kit.tsx";
import { CONN, type Card } from "../screen-connections.ts";
import { COPY, copyNow, readCopy } from "./copy.ts";
import { connect, repair, test, WAITS } from "./run.ts";

const { N, PICK, OFFLINE } = CONN;

/** The service of this part of the app, picked by an administrator. */
function Service({ kind }: { kind: string }) {
  const pick = OFFLINE ? null : PICK.of(kind);
  if (!pick) return null;
  return (
    <div className="o01cx-key o01cx-service" data-cx-service="">
      <Selector
        label="Service"
        options={pick.options}
        value={pick.now}
        onChange={name => PICK.pick(kind, name)}
        isDisabled={pick.busy}
        status={pick.failed ? { type: "error", message: pick.failed } : undefined}
        data-cx-pick={kind}
      />
      {PICK.waits(kind) ? (
        <Button
          variant="secondary"
          label="Use it"
          isLoading={pick.busy}
          onClick={() => PICK.use(kind)}
          data-cx-use={kind}
        />
      ) : null}
    </div>
  );
}

function Key({ c, note }: { c: Card; note: boolean }) {
  const [key, setKey] = useState(""),
    k = CONN.keyOf(c),
    busy = !!N.busy[k],
    said = N.msg[k],
    types = CONN.types(c),
    run = () => {
      setKey("");
      test(c, key.trim());
    };
  return (
    <>
      <div className="o01cx-key">
        <TextInput
          type="password"
          label={`Key of ${c.kindWords || c.kind}`}
          isLabelHidden
          autoComplete="off"
          hasSpellCheck={false}
          startIcon={<Icon name="key-round" />}
          placeholder={
            c.last4 ? `•••• ${c.last4.slice(-4)}` : types ? "Paste the key" : "The administrator types the key"
          }
          value={key}
          onChange={setKey}
          onEnter={run}
          isDisabled={busy || !types}
          status={said ? { type: said.ok ? "success" : "error", message: said.t } : undefined}
          data-cx-key={k}
        />
        <Button variant="secondary" label="Test" isLoading={busy} onClick={run} data-cx-test={k} />
        <Button variant="secondary" label="Connect" isDisabled={busy} onClick={() => connect(c)} data-cx-connect={k} />
      </div>
      {note ? (
        <small>
          {types
            ? "The key stays on the server. This page shows only its last 4 characters."
            : "Only the administrator types a key. Test and Connect use the key the server keeps."}
        </small>
      ) : null}
    </>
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

/** What an open connector holds, under its name; `note` says once in a list how a key is kept. */
export function Body({ c, note = true }: { c: Card; note?: boolean }) {
  const k = CONN.keyOf(c),
    off = c.state === "switched off",
    can = (c.can || []).includes("test"),
    said = N.msg[k],
    /* a test that just failed says why under the key */
    why = c.state === "failed" && said ? "" : CONN.waits(c);
  return (
    <div className="o01cx-body" data-cx-card={k} data-state={c.state}>
      {why ? <p role={c.state === "stopped" ? "alert" : undefined}>{why}</p> : null}
      {c.state === "stopped" ? (
        <div className="o01cx-stops">
          <span>Waits until it is repaired</span>
          {(WAITS[c.kind] || []).map(w => (
            <Badge key={w} variant="warning" label={w} data-cx-waits="" />
          ))}
          <Button
            variant="secondary"
            label="Repair"
            icon={<Icon name="wrench" />}
            onClick={() => repair(c)}
            data-cx-repair={k}
          />
        </div>
      ) : null}
      {CONN.types(c) ? <Service kind={c.kind} /> : null}
      {off || PICK.waits(c.kind) ? null : can ? (
        <Key c={c} note={note} />
      ) : (
        <small>{CONN.safeMsg(N.me?.reason, "Only an admin of the firm can change a key here.")}</small>
      )}
      {c.kind === "crm" && c.state === "connected" && can ? <Copy /> : null}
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
