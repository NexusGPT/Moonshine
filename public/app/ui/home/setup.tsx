/* The first steps on Home: the page before the first need, and the steps that are left while there is one. */
import { useEffect } from "react";
import { AlertDialog } from "@astryxdesign/core/AlertDialog";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { Heading } from "@astryxdesign/core/Heading";
import { List, ListItem } from "@astryxdesign/core/List";
import type { App } from "../../../../src/screen-types.ts";
import { Icon } from "../../_kit/react/kit.tsx";
import { Title, plus } from "../../_kit/react/page.tsx";
import { Sky } from "../../_kit/react/sky.tsx";
import { O01MODE } from "../data.ts";
import { DEMO_URL } from "../demo.ts";
import { startFromText, startNeed } from "../needs-list.ts";
import { copied, greeting, readCopied, recount } from "../screen-home.ts";
import { CopyLine, RemoveHeld } from "../held.tsx";
import { ServiceMark } from "../service-mark.tsx";
import {
  SETUP,
  change,
  clearSample,
  copyLine,
  doWithout,
  followCopy,
  heldGone,
  leading,
  openHome,
  type Row,
  setup
} from "../setup-card.ts";
import { APPBRAND } from "../words.ts";
import "../missing.css";
import "./home.css";

/** Puts the focus on a row's button once the row it was on is gone or drawn again. */
const focusRow = (kind: string) =>
  requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-setup-row="${kind}"] button`)?.focus());

const afterHeld = (K: App) => ({ done: () => heldGone(K, () => recount(K)), place: ".o01hm h1" });

/** The one line of Home about the CRM's copy, above the figures: who it kept although the CRM no longer lists them. */
export function AboutCopy({ K }: { K: App }) {
  const said = copyLine();
  return said ? (
    <section className="o01hm-copy" data-hm-copy="">
      <CopyLine said={said} {...afterHeld(K)} />
    </section>
  ) : null;
}

function Part({ K, r, next, main }: { K: App; r: Row; next?: Row; main: boolean }) {
  const { act, said, skip } = r;
  const without = async (part: NonNullable<Row["skip"]>["part"]) => {
    if (next) focusRow(next.kind);
    if (await doWithout(K, part)) return;
    K.toast("Not saved. Try again.");
    focusRow(r.kind);
  };
  return (
    <ListItem
      data-setup-row={r.kind}
      data-nc=""
      className={r.broken ? "broken" : r.done ? "done" : ""}
      startContent={<Icon name={r.broken && said ? said.icon : r.done ? "check" : r.icon} size={18} />}
      label={r.name}
      description={
        said ? (
          <span className={`o01hm-said ${said.tone ?? ""}`}>
            {r.broken ? null : <Icon name={said.icon} size={13} className={said.icon === "loader" ? "nc-spin" : ""} />}{" "}
            {said.words}
          </span>
        ) : r.done ? (
          (r.account ?? (r.kind === "crm" ? "Copied" : "Connected"))
        ) : undefined
      }
      endContent={
        <span className="o01hm-do">
          {r.logos
            .filter(l => l.paths?.length)
            .map(l => (
              <ServiceMark key={l.paths?.[0]?.[1]} {...l} />
            ))}
          {skip ? (
            <Button
              size="sm"
              variant="ghost"
              label={skip.says}
              data-setup-skip={skip.part}
              onClick={() => without(skip.part)}
            />
          ) : null}
          {act ? (
            <Button
              size="sm"
              variant={main ? "primary" : "secondary"}
              label={act.name ?? act.says}
              data-nc-connect={act.connect}
              data-go={act.go}
              data-said-act=""
              onClick={act.press}
            >
              {act.says}
            </Button>
          ) : null}
          {said?.hold ? <RemoveHeld hold={said.hold} {...afterHeld(K)} /> : null}
        </span>
      }
    />
  );
}

export function Steps({ K, empty = false }: { K: App; empty?: boolean }) {
  const left = setup({ empty });
  useEffect(() => openHome(K, () => recount(K)), [K]);
  useEffect(followCopy);
  if (!left) return null;
  const { rows, sample } = left,
    main = SETUP.sure ? undefined : leading(rows);
  return (
    <Card className="o01hm-setup" data-setup="">
      <Title>{rows.length ? "Get set up" : "Ready for your own work"}</Title>
      {rows.length ? (
        <List className="o01hm-steps" hasDividers>
          {rows.map((r, i) => (
            <Part key={r.kind} K={K} r={r} next={rows[i + 1]} main={r === main} />
          ))}
        </List>
      ) : null}
      {sample ? (
        <div className="o01hm-clear">
          <p>The Data engineer need and its people are a sample to look around with.</p>
          <Button
            size="sm"
            variant="secondary"
            label="Clear sample data"
            data-setup-sure=""
            onClick={() => change(K, { sure: true, failed: false })}
          />
        </div>
      ) : (
        <p className="o01hm-demo">
          <a href={DEMO_URL}>Explore the demo</a> The people and clients in it are invented. Nothing is saved.
        </p>
      )}
      {SETUP.failed ? (
        <Banner
          status="error"
          title="The sample data could not be cleared"
          description="Nothing was deleted; try again in a moment."
          endContent={<Button size="sm" variant="secondary" label="Try again" onClick={() => clearSample(K)} />}
        />
      ) : null}
      <AlertDialog
        isOpen={SETUP.sure}
        title="Clear the sample data?"
        description="This deletes the sample agency: its need with the searches run on it, and its people, clients, messages and tasks. What you made stays. It can’t be undone."
        cancelLabel="Keep it"
        actionLabel="Delete the sample"
        isActionLoading={SETUP.busy}
        onAction={() => clearSample(K)}
        onOpenChange={open => open || change(K, { sure: false })}
        data-setup-ask=""
      />
    </Card>
  );
}

/** What the app holds already, from its copy of the CRM; a count that could not be read is left out. */
function already() {
  const { people, clients, requests } = copied.n ?? { people: null, clients: null, requests: null },
    n = (v: number | null, one: string, many = `${one}s`) =>
      v ? plus(v, one, many).replace(/^\d+/, v.toLocaleString("en-US")) : "",
    have = [n(people, "person", "people"), n(clients, "client")].filter(Boolean),
    asks = n(requests, "open request");
  if (have.length) return `${have.join(" and ")} are already here${asks ? `, with ${asks} in the CRM` : ""}.`;
  return asks ? `${asks} in the CRM.` : "";
}

/** No need yet: for the administrator the card is the page; anybody else starts a first need here. */
export function First({ K }: { K: App }) {
  useEffect(() => {
    void readCopied(K);
  }, [K]);
  const crm = O01MODE?.available === true,
    here = already(),
    card = setup({ empty: true });
  return (
    <div className="ms-screen o01hm" data-o01hf="">
      <Sky className="first">
        <Heading level={1}>{greeting(K)}</Heading>
        <p>
          {[
            `${APPBRAND.name} is ready.`,
            here,
            card
              ? ""
              : crm
                ? `Start your first need: pick a request from the CRM and ${APPBRAND.name} writes the search from its job description.`
                : `Start your first need: paste or upload a job description and ${APPBRAND.name} writes the search from it.`
          ]
            .filter(Boolean)
            .join(" ")}
        </p>
        {card ? null : (
          <div className="o01hm-ways">
            {crm ? (
              <Button
                label="Start from a CRM request"
                icon={<Icon name="database" />}
                data-e29-crm=""
                onClick={() => startNeed(K)}
              />
            ) : null}
            <Button
              label="From a job description"
              icon={<Icon name="file-text" />}
              data-e29-jd=""
              onClick={() => startFromText(K)}
            />
          </div>
        )}
        <Steps K={K} empty />
      </Sky>
    </div>
  );
}
