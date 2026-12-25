/* The small cells the big tables share: a step, a mark, a text, two lines, a few tokens. */
import { Badge } from "@astryxdesign/core/Badge";
import type { App, Person } from "../../../../src/screen-types.ts";
import { Icon } from "../../_kit/react/kit.tsx";
import { type ContactMarks, optedOutIn, useMarks } from "../contact-marks.ts";
import { webLink } from "../dom.ts";
import { useGone } from "../gone.ts";
import { O01NEEDPAGE as P } from "../screen-need.ts";
import { APPSERVICE } from "../words.ts";

type Tone = "neutral" | "info" | "success" | "warning" | "error" | "cyan";
/** the app's own names of the tones, as Astryx names them */
const TONES: { [tone: string]: Tone } = { good: "success", warn: "warning", bad: "error", info: "info", sky: "cyan" };
export const Pill = ({ tone, icon, label }: { tone: string; icon: string; label: string }) => (
  <Badge
    variant={TONES[tone] ?? "neutral"}
    className={tone === "ink" ? "ms-ink" : ""}
    label={label}
    icon={<Icon name={icon} size={12} />}
  />
);
export const StepPill = ({ v }: { v: string }) => {
  const i = P.STEPS.indexOf(v);
  return i < 0 ? <Pill tone="mute" icon="minus" label={v} /> : <Pill tone={P.STONE[i]} icon={P.SIC[i]} label={v} />;
};
export const NoContact = () => (
  <span data-tip="Marked Do not contact in the CRM: no message, no sequence">
    <Pill tone="bad" icon="ban" label="Do not contact" />
  </span>
);
const NoEmail = ({ of }: { of: ContactMarks }) => (
  <span data-tip={`Opted out of e-mail ${optedOutIn(of)}. ${APPSERVICE.networkCap} is still possible.`}>
    <Pill tone="warn" icon="mail-x" label="No e-mail" />
  </span>
);
const NoCalls = () => <Pill tone="mute" icon="phone-off" label="No calls" />;
/** What the CRM says of reaching a person. "Do not contact" says it all, so it stands alone; nobody without a mark has a place for one.
    In a list (small) the two others are their icons: the words would cut the name. */
export function Marks({ of, small }: { of: ContactMarks; small?: boolean }) {
  if (of.doNotContact) return <NoContact />;
  if (!of.noEmail && !of.noCalls) return null;
  if (!small)
    return (
      <>
        {of.noEmail ? <NoEmail of={of} /> : null}
        {of.noCalls ? <NoCalls /> : null}
      </>
    );
  return (
    <span className="ms-marks">
      {of.noEmail ? (
        <span className="warn" role="img" aria-label="No e-mail" data-tip={`No e-mail: opted out ${optedOutIn(of)}`}>
          <Icon name="mail-x" />
        </span>
      ) : null}
      {of.noCalls ? (
        <span role="img" aria-label="No calls" data-tip="No calls">
          <Icon name="phone-off" />
        </span>
      ) : null}
    </span>
  );
}
/** the marks of a person the app holds, as the CRM says them now */
export const PersonMarks = ({ K, p, small }: { K: App; p: Person; small?: boolean }) => (
  <Marks of={useMarks(K, p)} small={small} />
);
/** a client or a person the CRM no longer lists: a plain word, nothing is wrong and nothing is to do */
export const LeftCrm = () => (
  <small className="ms-ic">
    <Icon name="unplug" size={12} />
    <span>No longer in the CRM</span>
  </small>
);
/** the same beside someone a need or a conversation still holds; nothing for anybody else */
export const NoLongerInCrm = ({ p }: { p: Pick<Person, "bo"> }) => (useGone(p.bo?.id) ? <LeftCrm /> : null);

export const None = ({ said = "Not stated" }: { said?: string }) => <span className="z">{said}</span>;
export const Text = ({ children }: { children: string }) =>
  children ? <span title={children}>{children}</span> : <None />;
export const Two = ({ a, b }: { a: string; b?: string }) =>
  a ? (
    <span className="ms-two" title={[a, b].filter(Boolean).join("\n")}>
      <span>{a}</span>
      {b ? <small>{b}</small> : null}
    </span>
  ) : (
    <None />
  );
/** the person's own page on the network, when the address is one of the web */
export const Profile = ({ of, href, from = "" }: { of: string; href: string | null | undefined; from?: string }) => {
  const to = webLink(href);
  return to ? (
    <a
      href={to}
      target="_blank"
      rel="noopener"
      aria-label={`Open ${of} in ${APPSERVICE.search}`}
      data-tip={`Open in ${APPSERVICE.search}${from}`}
    >
      <Icon name="external-link" />
    </a>
  ) : null;
};
/** the first of the values and the count of the others; `first` brings those that hold a searched word to the front */
export function Tokens({ xs: all, first = [], most = 2 }: { xs: string[]; first?: string[]; most?: number }) {
  const has = (x: string) => first.some(w => x.toLowerCase().includes(w)),
    xs = first.length ? [...all.filter(has), ...all.filter(x => !has(x))] : all;
  return xs.length ? (
    <span className="ms-toks" title={xs.join(", ")}>
      <span>{xs.slice(0, most).join(", ")}</span>
      {xs.length > most ? <small className="num">+{xs.length - most}</small> : null}
    </span>
  ) : (
    <None />
  );
}
