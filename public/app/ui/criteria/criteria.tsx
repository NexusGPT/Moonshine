/* The Criteria page of a need: what the search goes by, the must-haves and the scored criteria, and how one score adds up.
   "Calibrate" shows the calibration in its place. state.ts holds what it does. */
import { useEffect, useRef, useState } from "react";
import { Button } from "@astryxdesign/core/Button";
import { EmptyState } from "@astryxdesign/core/EmptyState";
import { Token } from "@astryxdesign/core/Token";
import type { App, Criterion, Needs, ScreenView } from "../../../../src/screen-types.ts";
import { Icon, Press } from "../../_kit/react/kit.tsx";
import { Head, Title, plus } from "../../_kit/react/page.tsx";
import { Calibration } from "../calib/calibration.tsx";
import { Logo } from "../need-parts.tsx";
import { usePhone } from "../table/table.tsx";
import { APPBRAND, APPSERVICE } from "../words.ts";
import { HowScored } from "./score.tsx";
import { C, arrive, calibrate, confirm, editOne, enter, hasOwn, host, openLine, stop, weightsFrom } from "./state.ts";
import { share, total } from "./weights.ts";
import { CriterionWindow } from "./window.tsx";
import { openList } from "./window.ts";
import "./criteria.css";

/** what the search goes by; it has no weight, so it is only shown here */
function SearchCriteria({ X }: { X: Needs }) {
  const set = X.groups.filter(g => g.inc.length || g.exc.length),
    rest = X.groups.length - set.length;
  return (
    <section>
      <Title
        said={`They decide who comes back from ${APPSERVICE.searchHead} and the CRM. No weight.`}
        end={<Button size="sm" variant="ghost" label="Edit" data-go="o01-search" data-arg="state=manual" />}
      >
        Search criteria
      </Title>
      <dl className="cr-facts">
        {set.map(g => (
          <div key={g.id}>
            <dt>
              <Icon name={g.ic} />
              {g.l}
            </dt>
            {g.inc.map(v => (
              <dd key={v}>
                <Token size="sm" label={v} />
              </dd>
            ))}
            {g.exc.map(v => (
              <dd key={v}>
                <Token size="sm" icon={<Icon name="ban" size={12} />} label={`not ${v}`} />
              </dd>
            ))}
          </div>
        ))}
        {rest > 0 ? (
          <Button
            size="sm"
            variant="ghost"
            label={plus(rest, "more field")}
            icon={<Icon name="plus" />}
            data-go="o01-search"
            data-arg="state=manual"
          />
        ) : null}
      </dl>
    </section>
  );
}

function Line({ X, c }: { X: Needs; c: Criterion }) {
  const m = X.model,
    open = C.open === c.id,
    phone = usePhone(),
    edit = () => editOne(m, c),
    part = share(m, c),
    row = useRef<HTMLTableRowElement>(null);
  /* "How this is computed" of a profile opens this line */
  useEffect(() => {
    if (C.read.crit === c.id) row.current?.scrollIntoView({ block: "center" });
  }, [c.id]);
  return (
    <tr
      ref={row}
      data-open=""
      data-cr-row={c.id}
      data-crit={c.id}
      data-type={c.must ? "must" : "nice"}
      aria-expanded={open}
      className={open ? "on" : ""}
      onClick={phone ? edit : () => openLine(c.id)}
    >
      <td>
        <Press label={c.name} className="ms-open" />
        <p className={open ? "" : "cr-short"}>{c.def}</p>
        {open ? (
          <div data-detail={c.id}>
            <Button
              size="sm"
              variant="secondary"
              label="Edit"
              icon={<Icon name="pencil" />}
              data-cr-edit={c.id}
              onClick={e => {
                e.stopPropagation();
                edit();
              }}
            />
          </div>
        ) : null}
      </td>
      {c.must ? null : (
        <td className="r">
          <span className="cr-share">
            <span>
              <b className="num" data-cr-weight="">
                {m.S.w[c.id] || 0}
              </b>
              {total(m) === 100 ? "%" : <small className="num">{Math.round(part)}% of the match</small>}
            </span>
            <i style={{ "--v": part / 100 }} />
          </span>
        </td>
      )}
    </tr>
  );
}

function Assessment({ K, X }: { K: App; X: Needs }) {
  const m = X.model,
    all = total(m),
    lines = (list: Criterion[]) => (
      <table className="ms-table">
        <tbody>
          {list.map(c => (
            <Line key={c.id} X={X} c={c} />
          ))}
        </tbody>
      </table>
    );
  return (
    <section>
      <Title
        said={
          C.note ? (
            <span role="status" data-cr-note="">
              {C.note}
            </span>
          ) : null
        }
        end={
          <Button
            size="sm"
            variant="secondary"
            label="Add criteria"
            icon={<Icon name="plus" />}
            data-cr-add=""
            onClick={() => {
              C.note = "";
              openList(host);
            }}
          />
        }
      >
        Assessment criteria
      </Title>
      <div className="cr-band">
        <b>Must-have, yes or no</b>
        <small>A person who fails one is ranked below everyone who passes.</small>
      </div>
      {m.musts.length ? lines(m.musts) : <p className="z cr-none">None</p>}
      <div className="cr-band">
        <b>Scored, with a weight</b>
        <small data-cr-calwhen="">{weightsFrom(X)}</small>
        <span className="ms-end">
          <Button
            size="sm"
            variant="secondary"
            label="Calibrate"
            icon={<Icon name="scale" />}
            data-s-round=""
            onClick={() => {
              calibrate(K, X);
              K.redraw();
            }}
          />
        </span>
      </div>
      {m.scored.length ? lines(m.scored) : <p className="z cr-none">None</p>}
      {all && all !== 100 ? (
        <small data-cr-wnote="">
          Weights add up to {all}. {APPBRAND.name} rescales them to 100%.
        </small>
      ) : null}
    </section>
  );
}

const Confirmed = ({ K, X }: { K: App; X: Needs }) => {
  const ok = X.critOK();
  return ok ? (
    <span>
      Confirmed on {X.okDate(ok)}
      {ok.by ? ` by ${ok.by}` : ""}
    </span>
  ) : (
    <>
      <span>No person of this need has a score yet.</span>
      <Button
        size="sm"
        variant="primary"
        label="Confirm criteria"
        icon={<Icon name="check" />}
        data-cr-confirm=""
        onClick={() => confirm(K, X)}
      />
    </>
  );
};

const NoNeed = () => (
  <div className="ms-screen">
    <EmptyState
      data-cr-noneed=""
      headingLevel={2}
      icon={<Icon name="list-checks" size={22} />}
      title="No need yet"
      description="Criteria belong to a need. Create a need first, then write its criteria."
      actions={<Button variant="primary" label="New need" icon={<Icon name="plus" />} data-go="o01-newneed" />}
    />
  </div>
);
const NoCriteria = () => (
  <EmptyState
    data-cr-nocrit=""
    headingLevel={2}
    icon={<Icon name="list-checks" size={22} />}
    title="No criteria yet"
    description={`${APPBRAND.name} drafts the criteria of this need from its job text. You can also write them by hand on the need's Brief.`}
    actions={<Button variant="primary" label="Open the Brief" icon={<Icon name="file-text" />} data-go="o01-need" />}
  />
);

const CriteriaPage: ScreenView = ({ K }) => {
  useState(arrive);
  const X = enter(K),
    top = useRef<HTMLDivElement>(null),
    calib = hasOwn(X) ? C.calib : null,
    calibrating = !!calib,
    was = useRef(calibrating);
  /* the calibration, and the page after it, start at their top */
  useEffect(() => {
    if (was.current !== calibrating) top.current?.parentElement?.scrollTo(0, 0);
    was.current = calibrating;
  }, [calibrating]);
  const n = X.open;
  if (!n) return <NoNeed />;
  const { musts, scored } = X.model;
  return (
    <div className="ms-screen cr" ref={top}>
      <Head
        title={
          <span className="cr-title">
            <Logo K={K} n={n} size="sm" />
            <span>
              {calib
                ? "Calibrate the weights"
                : hasOwn(X)
                  ? `${plus(musts.length, "must-have")}, ${scored.length} scored ${scored.length === 1 ? "criterion" : "criteria"}`
                  : "Criteria"}
            </span>
          </span>
        }
        said={[n.need, n.client, n.clientTeam].filter(Boolean).join(" · ")}
      >
        {calib ? (
          <Button
            size="sm"
            variant="secondary"
            label="Back to the criteria"
            icon={<Icon name="arrow-left" />}
            data-cr-calx=""
            data-s-stop=""
            onClick={() => stop(K)}
          />
        ) : (
          <>
            {C.back ? (
              <Button
                size="sm"
                variant="secondary"
                label="Back to the search"
                icon={<Icon name="arrow-left" />}
                data-go="o01-searches"
                data-arg={C.back}
                data-cr-back=""
              />
            ) : null}
            {hasOwn(X) ? <Confirmed K={K} X={X} /> : null}
          </>
        )}
      </Head>
      <div className="ms-page">
        {calib ? (
          <Calibration K={K} of={calib.of} />
        ) : hasOwn(X) ? (
          <>
            <SearchCriteria X={X} />
            <div className="cr-two">
              <Assessment K={K} X={X} />
              <HowScored K={K} X={X} />
            </div>
          </>
        ) : (
          <NoCriteria />
        )}
      </div>
      <CriterionWindow />
    </div>
  );
};
export default CriteriaPage;
