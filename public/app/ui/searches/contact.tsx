/* How to reach a person of a search: the e-mails, phones and pages that are known, and the one button that asks for what is not. */
import { Button } from "@astryxdesign/core/Button";
import type { App, Person, SearchRec } from "../../../../src/screen-types.ts";
import { Icon } from "../../_kit/react/kit.tsx";
import { useStop } from "../contact-marks.ts";
import { Pill } from "../table/cells.tsx";
import { type Way, askReach, isWhole, reachOf } from "./contact.ts";

const copy = (K: App, v: string) => {
  navigator.clipboard?.writeText(v).catch(() => {});
  K.toast(`Copied: ${v}`);
};
/** `stop`: why nobody may write there; the address is text then, and no link opens a mail program */
const Known = (props: { K: App; w: Way; icon: "mail" | "phone"; href: string; stop?: string }) => {
  const { K, w, icon, href, stop } = props;
  return (
    <li data-ct={icon}>
      <Icon name={icon} />
      {stop ? (
        <span data-tip={stop}>{w.value}</span>
      ) : (
        <a className="ms-lnk" href={href} title={w.value}>
          {w.value}
        </a>
      )}
      <small>{w.kind}</small>
      <Button
        size="sm"
        variant="ghost"
        isIconOnly
        label={`Copy ${w.value}`}
        icon={<Icon name="copy" />}
        data-tip="Copy"
        data-sr-copy={w.value}
        onClick={() => copy(K, w.value)}
      />
    </li>
  );
};

export function Contact({ K, S, p }: { K: App; S: SearchRec; p: Person }) {
  const stop = useStop(K, p, true),
    r = reachOf(p, S.runId),
    { button: b, note } = r;
  return (
    <div data-rn-box={p.id} data-rn-state={note?.k ?? "known"}>
      <ul className="srs-ways">
        {r.mails.map(w => (
          <Known key={w.value} K={K} w={w} icon="mail" href={`mailto:${w.value}`} stop={stop} />
        ))}
        {r.phones.map(w => (
          <Known key={w.value} K={K} w={w} icon="phone" href={`tel:${w.value.replace(/[^\d+]/g, "")}`} />
        ))}
        {r.links.map(l => (
          <li key={l.url}>
            <Icon name="external-link" />
            <a className="ms-lnk" href={l.url} target="_blank" rel="noopener noreferrer" title={l.url} data-ct-link="">
              {l.name}
            </a>
          </li>
        ))}
      </ul>
      {r.marks.map(m => (
        <Pill
          key={m.text}
          tone={m.warn ? "warn" : "mute"}
          icon={m.warn ? "circle-alert" : "circle-check"}
          label={m.text}
        />
      ))}
      {r.none.map(t => (
        <p key={t} className="z" data-ct-none="">
          {t}
        </p>
      ))}
      {b ? (
        <Button
          size="sm"
          variant="secondary"
          label={b.text}
          icon={<Icon name={b.again ? "rotate-cw" : "mail"} />}
          isLoading={b.busy}
          isDisabled={b.busy}
          {...{ [isWhole(p) ? "data-rn-ask" : "data-ct-ask"]: p.id }}
          onClick={() => askReach(K, p, S.runId)}
        />
      ) : null}
      {note ? (
        <small className={note.warn ? "w" : ""} data-reach={note.k}>
          {note.text}
        </small>
      ) : null}
    </div>
  );
}
