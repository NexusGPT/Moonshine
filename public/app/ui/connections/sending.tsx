/* Whether messages really leave, under the messaging row: a switch of the administrator's, unless the server's setting decides it.
   Turning it on asks once more: from then on, people are written to. */
import { AlertDialog } from "@astryxdesign/core/AlertDialog";
import { Switch } from "@astryxdesign/core/Switch";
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
  const { on, by } = sending;
  return (
    <div data-cx-sending={on ? "on" : "off"}>
      <Switch
        label="Real sending"
        description={`${on ? "Sequences send from each member's own account." : "You can prepare messages, and nothing is sent."}${by === "server" ? " Set on the server, with APP_LIVE_SENDS." : ""}`}
        labelPosition="start"
        labelSpacing="spread"
        width="100%"
        value={on}
        isDisabled={by !== "screen" || !N.me?.admin}
        onChange={to => (to ? ask(true) : turnSending(false))}
      />
      <AlertDialog
        isOpen={N.turning}
        title="Turn on real sending?"
        description="Running sequences start writing to people within minutes, in your sending hours."
        cancelLabel="Keep it off"
        actionLabel="Turn it on"
        onAction={() => turnSending(true)}
        onOpenChange={open => open || ask(false)}
      />
    </div>
  );
}
