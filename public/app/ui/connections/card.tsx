/* One connector on its row: what it does, the service behind it, its state and the one thing to do next, which opens the
   connector's own window; the copy of a CRM is under its row. */
import { Badge } from "@astryxdesign/core/Badge";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Icon } from "../../_kit/react/kit.tsx";
import { CONN, type Card } from "../screen-connections.ts";
import { copySaid } from "../crm-copy-state.ts";
import { CopyLine } from "../held.tsx";
import { readAnew, SETUP_URL } from "../read-ahead.ts";
import { ServiceMark } from "../service-mark.tsx";
import { Sending } from "./sending.tsx";
import { connect, leave, stopUsing, tryAgain } from "./run.ts";

const { N, COPY } = CONN;

/** The way out of a service that does not work: a click says what comes back, a second one does it. */
function Leave({ c }: { c: Card }) {
  const words = CONN.choices().leave(c.kind),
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

/** the service behind the part, then the account it reached or the permission it lacks */
function Service({ r }: { r: ReturnType<typeof CONN.rowOf> }) {
  const [lacks, ...more] = r.lacks;
  return (
    <small className="o01cx-is">
      {r.by ? <span className="o01cx-by">{r.by}</span> : null}
      {lacks ? (
        <span className="o01cx-who">
          Missing <code>{lacks}</code>
          {more.length ? ` and ${more.length} more` : ""}
        </span>
      ) : r.who ? (
        <span className="o01cx-who" title={r.who}>
          {r.who}
        </span>
      ) : null}
      {r.testAccount ? <span className="o01cx-who">Test account</span> : null}
      {r.by ? null : r.does}
    </small>
  );
}

/** @param quiet another row of its group is the next step */
export function Row({ c, quiet }: { c: Card; quiet?: boolean }) {
  const again = () => {
    COPY.leave(); /* asked about again at the next draw */
    void readAnew(SETUP_URL); /* Home draws what was read last while it asks */
    CONN.redraw();
  };
  const r = CONN.rowOf(c),
    k = CONN.keyOf(c),
    says = [r.why, N.says[k]].filter(Boolean),
    copy = CONN.copyOf(c),
    sends = c.kind === "messaging" && !!N.sending,
    press = () => (r.tries ? tryAgain(c) : connect(c));
  return (
    // biome-ignore lint/a11y/useSemanticElements: a connector and its controls are one group, not a set of form fields
    <div
      role="group"
      data-cx-tile={k}
      data-state={c.state}
      aria-label={`${r.name}: ${N.busy[k] ? "Testing" : r.state}`}
    >
      {/* the whole line takes the click, its button takes the keyboard */}
      {/* biome-ignore lint/a11y/noStaticElementInteractions lint/a11y/useKeyWithClickEvents: the button on the line does the same */}
      <div
        className="o01cx-top o01cx-row"
        data-open={r.action ? "" : undefined}
        onClick={() => r.action && !N.busy[k] && press()}
      >
        {c.logo && r.by ? <ServiceMark {...c.logo} /> : <Icon name={r.icon} size={16} />}
        <b>{r.name}</b>
        <Service r={r} />
        <Badge
          variant={N.busy[k] ? "neutral" : r.tone}
          icon={N.busy[k] ? undefined : <Icon name={r.sign} />}
          label={N.busy[k] ? "Testing" : r.state}
        />
        <span className="o01cx-do">
          {r.fixed ? <small>Set on the server</small> : null}
          {r.action ? (
            <Button
              size="sm"
              variant={r.main ? (quiet ? "secondary" : "primary") : r.tries ? "secondary" : "ghost"}
              label={r.label}
              isDisabled={N.busy[k]}
              data-cx-open={r.tries ? undefined : k}
              data-cx-try={r.tries ? k : undefined}
            >
              {r.action}
            </Button>
          ) : null}
        </span>
      </div>
      {says.length || r.broken || copy || sends ? (
        <div className="o01cx-body">
          {says.map(t => (
            <p key={t} role="status">
              {t}
            </p>
          ))}
          {r.broken ? <Leave c={c} /> : null}
          {sends ? <Sending /> : null}
          {/* how its copy stands: the row above keeps its own state, for the key works */}
          {copy ? (
            <div data-cx-copy="">
              <CopyLine
                said={copySaid(copy, !!N.me?.admin, { start: COPY.start, again: COPY.again })}
                done={again}
                place="[data-cx-copy]"
              />
            </div>
          ) : null}
        </div>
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
