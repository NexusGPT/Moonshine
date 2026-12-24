/* The Brief part: what waits, the document of the need, and beside it the answers of the team, the client and the best people. */
import { useLayoutEffect, useRef, useState } from "react";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { ProgressBar } from "@astryxdesign/core/ProgressBar";
import { Skeleton } from "@astryxdesign/core/Skeleton";
import type { App, Need } from "../../../../src/screen-types.ts";
import { Html, Icon } from "../../_kit/react/kit.tsx";
import { Title, plus } from "../../_kit/react/page.tsx";
import { type Detail, O01NEEDDOC } from "../need-doc.ts";
import { O01NEEDPAGE as P } from "../screen-need.ts";
import { APPSERVICE } from "../words.ts";
import { Client } from "./client.tsx";
import { isReal } from "./facts.ts";
import { type PartOf, many } from "./parts.tsx";
import * as requests from "./requests.ts";

function Banners({ n }: { K: App; n: Need }) {
  const top = P.ranked(),
    running = P.searchesOf(n).filter(s => P.runOf(s)),
    first =
      !P.shut(n) &&
      n.state !== "filled" &&
      top.length > 0 &&
      P.critOk(n) &&
      top.every(p => P.stepOf(p) < 2) &&
      !P.calibrated(n);
  if (n.state === "filled") {
    const who = top.find(p => P.stepOf(p) === 5),
      when = n.filledAt ? ` on ${P.dayTxt(String(n.filledAt).slice(0, 10))}` : "";
    return (
      <Banner
        status="success"
        title="Filled"
        description={`${who ? `The client accepted ${who.short}${when}. ` : ""}The searches of this need are stopped.`}
        data-s-done=""
        endContent={
          <>
            <Button
              size="sm"
              variant="secondary"
              label="Reopen"
              data-s-reopen=""
              onClick={() => P.setState(n, "running")}
            />
            <Button size="sm" variant="secondary" label="New need" icon={<Icon name="plus" />} data-go="o01-newneed" />
          </>
        }
      />
    );
  }
  if (running.length) {
    const r = P.runOf(running[0]),
      from = [...new Set(running.map(s => s.src).filter(Boolean))].join(" and ") || `${APPSERVICE.searchHead} and CRM`;
    return (
      <Banner
        status="info"
        title={r?.total ? `Reading people: ${many(r.taken ?? 0)} of ${many(r.total)}` : `Searching ${from}`}
        description={`${r?.total ? "" : `${plus(top.length, "person", "people")} read so far. `}Each one is scored as they arrive.`}
        data-s-running=""
        endContent={
          <Button
            size="sm"
            variant="secondary"
            label="Stop"
            icon={<Icon name="square" />}
            data-s-stop=""
            onClick={() => P.stopNeed(n)}
          />
        }
      >
        <ProgressBar
          label="People read"
          isLabelHidden
          value={r?.taken ?? 0}
          max={r?.total ?? 100}
          isIndeterminate={!r?.total}
        />
      </Banner>
    );
  }
  if (!first) return null;
  const meet = top.filter(p => !P.failsGate(p)).length;
  return (
    <Banner
      status="info"
      title={`${plus(top.length, "person", "people")} found`}
      description={`${many(meet)} of them ${meet === 1 ? "meets" : "meet"} every must-have. Calibrate by reviewing one person at a time.`}
      data-s-first=""
      endContent={
        <>
          <Button
            size="sm"
            variant="secondary"
            label={top.length === 1 ? "Review the person" : `Review the ${many(top.length)}`}
            data-s-review=""
            onClick={() => P.pickTab("people")}
          />
          <Button
            size="sm"
            variant="secondary"
            label="Calibrate"
            icon={<Icon name="sliders-horizontal" />}
            data-s-cal=""
            onClick={() => P.calibrate(n)}
          />
        </>
      }
    />
  );
}

/* The document draws and saves itself (need-doc.ts): one element for one need, kept while the page is drawn again so that nothing being
   typed is lost, and taken away with its need. */
type Held = { key: string; el: HTMLElement; weights: string };
let held: Held | null = null;
let tell: (kind: string, detail?: Detail) => void = () => {};

function Document({ K, n, bump }: PartOf) {
  const box = useRef<HTMLDivElement>(null),
    X = P.data(K),
    [viewer, setViewer] = useState(false),
    said = O01NEEDDOC.state(P.docId(n));
  useLayoutEffect(() => {
    tell = (kind, detail) => {
      if (kind === "start") {
        if (held) requests.openSlot(K, X, n, held.el, detail?.way, detail?.slot);
      } else if (kind === "viewer-open" || kind === "viewer-close") setViewer(kind === "viewer-open");
      else if (kind === "notes-all") P.pickTab("notes");
      else {
        if (kind === "criteria" && !n.critMade && !isReal()) {
          n.critMade = true;
          X.save("needs");
        }
        bump();
      }
    };
    if (!box.current) return;
    const key = [X.needs.indexOf(n), P.docId(n), n.boId || ""].join("|"),
      { model } = X,
      weights = P.critOwn(n) ? JSON.stringify([model.crit.map(c => c.id), model.S.w]) : "";
    if (held && held.key !== key) {
      O01NEEDDOC.unmount(held.el);
      held.el.remove();
      held = null;
    }
    if (!held) {
      const el = document.createElement("div");
      box.current.append(el);
      O01NEEDDOC.mount(el, {
        K,
        X,
        need: n,
        readOnly: P.shut(n),
        noCriteria: () => !P.critOwn(n),
        jobNote: () => requests.filledNote(K, X, n),
        onChange: (kind, detail) => tell(kind, detail)
      });
      requests.wire(K, X, n, el, () => O01NEEDDOC.refresh(el));
      requests.load(K, X, n, el);
      held = { key, el, weights };
    } else {
      if (held.el.parentElement !== box.current) box.current.append(held.el);
      const ned: { redrawCrit?: () => void } | undefined = Reflect.get(held.el, "__ned");
      if (held.weights !== weights && !held.el.contains(document.activeElement)) ned?.redrawCrit?.();
      held.weights = weights;
    }
  });
  return (
    <div className={`nd-doc ${viewer ? "viewer" : ""}`}>
      <small className="nd-saved" data-s-saved="" aria-live="polite">
        {said === "saving" ? "Saving" : said === "saved" ? "Saved" : ""}
      </small>
      <div ref={box} data-s-docmount="" />
    </div>
  );
}

function Best({ K, n }: PartOf) {
  const top = P.ranked(),
    running = P.searchesOf(n).some(s => P.runOf(s));
  return (
    <section data-s-best="">
      <Title
        said={top.length ? `${Math.min(3, top.length)} of ${many(top.length)}` : ""}
        end={
          top.length ? (
            <Button size="sm" variant="ghost" label="Open all" data-s-openall="" onClick={() => P.pickTab("people")} />
          ) : null
        }
      >
        Best matches
      </Title>
      {top.slice(0, 3).map(p => (
        <button
          key={K.idx(p)}
          type="button"
          className="ms-who nd-best"
          data-s-bmrow={K.idx(p)}
          onClick={() => {
            Object.assign(P.Q, { person: K.idx(p) });
            P.pickTab("people");
          }}
        >
          <Html html={K.av(p, 28)} />
          <span>
            <b>{p.short}</b>
            <small title={p.current}>{[P.STEPS[P.stepOf(p)], p.current].filter(Boolean).join(" · ")}</small>
          </span>
          <Html html={P.data(K).ringOf(p, 30)} />
        </button>
      ))}
      {top.length ? null : running ? (
        <Skeleton height={36} />
      ) : (
        <p className="nd-none">
          <small>No one yet. People appear here after the first search.</small>
          {n.started || n.boId || n.jobText ? (
            <Button
              size="sm"
              variant="secondary"
              label="Set up a search"
              icon={<Icon name="search" />}
              onClick={() => P.pickTab("searches")}
            />
          ) : null}
        </p>
      )}
    </section>
  );
}

export function Brief(part: PartOf) {
  const { K, n } = part;
  return (
    <div className="nd-stack">
      <Banners K={K} n={n} />
      <div className="nd-two-col">
        <Document {...part} />
        <div className="nd-rail">
          <Client {...part} />
          <Best {...part} />
          {n.briefAnswers?.length ? (
            <section>
              <Title>Hiring team answers</Title>
              <dl className="nd-qa">
                {n.briefAnswers.map(q => (
                  <div key={q.text}>
                    <dt>{q.text}</dt>
                    <dd>{q.answer}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ) : null}
          {n.callQuestions?.length ? (
            <section>
              <Title>Ask on the first call</Title>
              <ul className="nd-ask">
                {n.callQuestions.map(q => (
                  <li key={q}>{q}</li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>
      </div>
    </div>
  );
}
