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
import { copied, greeting, readCopied } from "../screen-home.ts";
import { SETUP, change, clearSample, setup } from "../setup-card.ts";
import { APPBRAND } from "../words.ts";
import "./home.css";

export function Steps({ K, need = true }: { K: App; need?: boolean }) {
  const left = setup({ need });
  if (!left) return null;
  const { rows, done, sample } = left;
  return (
    <Card className="o01hm-setup" data-setup="">
      <Title said={done && rows.length ? `${done} of ${rows.length} done` : null}>
        {rows.length ? "Get set up" : "Ready for your own work"}
      </Title>
      {rows.length ? (
        <List className="o01hm-steps">
          {rows.map(r => (
            <ListItem
              key={r.title}
              className={r.done ? "done" : ""}
              startContent={<Icon name={r.done ? "circle-check" : "circle"} size={18} />}
              label={r.title}
              description={r.done ? "Done" : r.until}
              endContent={
                r.done ? null : (
                  <Button size="sm" variant="secondary" label={`${r.act}: ${r.title}`} data-go={r.go}>
                    {r.act}
                  </Button>
                )
              }
            />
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
      ) : null}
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
        description="This deletes the sample need, its ten people and their messages, sequence and tasks. What you made stays. It can’t be undone."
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

/** no need yet: the ways to a first one, and the steps that are left */
export function First({ K }: { K: App }) {
  useEffect(() => {
    void readCopied(K);
  }, [K]);
  const crm = O01MODE?.available === true,
    jd = (
      <Button
        key="jd"
        label="From a job description"
        icon={<Icon name="file-text" />}
        aria-haspopup="dialog"
        data-e29-jd=""
      />
    );
  return (
    <div className="ms-screen o01hm" data-o01hf="">
      <Sky className="first">
        <Heading level={1}>{greeting(K)}</Heading>
        <p>
          {APPBRAND.name} is ready. {already()} Start your first need:{" "}
          {crm
            ? `pick a request from the CRM and ${APPBRAND.name} writes the search from its job description.`
            : `paste or upload a job description and ${APPBRAND.name} writes the search from it.`}
        </p>
        <div className="o01hm-ways">
          {crm ? (
            <>
              <Button
                label="Start from a CRM request"
                icon={<Icon name="database" />}
                aria-haspopup="dialog"
                data-e29-crm=""
              />
              {jd}
            </>
          ) : (
            <>
              {jd}
              <Button label="Connect a CRM first" icon={<Icon name="plug" />} data-go="o01-connections" />
            </>
          )}
        </div>
        <Steps K={K} need={false} />
      </Sky>
    </div>
  );
}
