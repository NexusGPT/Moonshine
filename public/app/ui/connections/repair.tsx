/* Repair of an own account that stopped: connect it again, the test runs by itself, and what waited runs now. */
import { Badge } from "@astryxdesign/core/Badge";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Dialog, DialogHeader } from "@astryxdesign/core/Dialog";
import { Step, Stepper } from "@astryxdesign/core/Stepper";
import { CONN } from "../screen-connections.ts";
import { WAITS, repair, repairNext, repairWindow, repairing } from "./run.ts";

const STEPS = ["Connect", "Test", "Runs again"];

export function Repair() {
  const R = CONN.N.repair,
    c = repairing();
  if (!R || !c) return null;
  const name = c.kindWords || c.kind,
    close = () => repair(null);
  return (
    /* a connector's own window opened from here lies over the page, so this one steps aside for it */
    <Dialog isOpen={!CONN.N.win} purpose="form" width={460} onOpenChange={open => open || close()}>
      <DialogHeader title={`Repair ${name}`} onOpenChange={close} />
      <div className="o01cx-repair">
        <Stepper activeStep={R.step - 1} label="Steps of the repair" density="compact">
          {STEPS.map((label, i) => (
            <Step key={label} step={i} label={label} />
          ))}
        </Stepper>
        {R.step === 1 ? (
          <p data-cx-repair-why="">
            It stopped: {CONN.safeMsg(c.reason, "the hourly check could not reach the account")}. Connect it again and
            its test runs at once.
          </p>
        ) : null}
        {R.step === 2 && !R.res ? <p role="status">The test of {name} runs by itself.</p> : null}
        {R.step === 2 && R.res ? (
          <Banner
            status={R.res.ok ? "success" : "error"}
            title={R.res.ok ? R.res.t : CONN.N.msg[R.key]?.t || R.res.t}
            data-cx-repair-res=""
          />
        ) : null}
        {R.step === 3 ? (
          <p>
            These work again from now:{" "}
            {(WAITS[c.kind] || []).map(w => (
              <Badge key={w} variant="success" label={w} />
            ))}
          </p>
        ) : null}
        <footer>
          {R.step === 2 && R.res && !R.res.ok ? (
            <Button
              variant="primary"
              label="Open its Connect window"
              onClick={() => repairWindow()}
              data-cx-repair-again=""
            />
          ) : R.step === 3 ? (
            <Button variant="primary" label="Done" onClick={close} data-cx-repair-done="" />
          ) : (
            <Button
              variant="primary"
              label={R.step === 1 ? "Connect again" : "Next"}
              isLoading={R.step === 2 && !R.res}
              onClick={() => repairNext()}
              data-cx-repair-next=""
            />
          )}
        </footer>
      </div>
    </Dialog>
  );
}
