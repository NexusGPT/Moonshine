/* Whether messages really leave, under the messaging row: said in words, and turned on or off by an administrator, unless the
   server's setting decides it. Turning it on asks once more: from then on, people are written to. */
import { Button } from "@astryxdesign/core/Button";
import { CONN } from "../screen-connections.ts";
import { turnSending } from "./run.ts";

const { N } = CONN;
const ask = (on: boolean) => {
  N.turning = on;
  CONN.redraw();
};

export function Sending() {
  const { sending } = N;
  if (!sending) return null;
  const mine = sending.by === "screen" && !!N.me?.admin;
  return (
    <div data-cx-sending={sending.on ? "on" : "off"}>
      <p>
        {sending.on
          ? "Real sending is on. Sequences send from each member's own account."
          : "Real sending is off. You can prepare messages, and nothing is sent."}
        {sending.by === "server" ? " It is set on the server, with APP_LIVE_SENDS." : ""}
      </p>
      {!mine ? null : sending.on ? (
        <div className="o01cx-key">
          <Button size="sm" variant="ghost" label="Turn off real sending" onClick={() => turnSending(false)} />
        </div>
      ) : N.turning ? (
        <div className="o01cx-key">
          <small>Running sequences start writing to people within minutes, in your sending hours.</small>
          <Button size="sm" variant="secondary" label="Turn it on" onClick={() => turnSending(true)} />
          <Button size="sm" variant="ghost" label="Keep it off" onClick={() => ask(false)} />
        </div>
      ) : (
        <div className="o01cx-key">
          <Button size="sm" variant="secondary" label="Turn on real sending" onClick={() => ask(true)} />
        </div>
      )}
    </div>
  );
}
