/* The clients of the side bar as they are drawn: a line per client, its needs under it, and four lines of information on the
   open need. Drawn by hand and not with SideNavItem: a client has its arrow before its name, and its name, its arrow and its
   plus are three targets of one line, where Astryx's row has its arrow after the name and always in sight. */
import { useLayoutEffect, useRef, type MouseEvent } from "react";
import type { App } from "../../../../src/screen-types.ts";
import { address } from "../../_kit/app.ts";
import { Html, Icon } from "../../_kit/react/kit.tsx";
import { O01LOGO } from "../data.ts";
import { one } from "../dom.ts";
import { O01NEED, O01NEEDCLOSE } from "../screen-need.ts";
import { needNext } from "../searches/schedule.ts";
import { data } from "../search/state.ts";
import { shared } from "../shared.ts";
import { fold, keepScroll, NO_CLIENT, newNeed, openClient, scrolled, unfolded } from "./clients.ts";
import type { SbClient, SbNeed } from "./clients.ts";
import { FRAME } from "./frame.ts";

const Waits = ({ n, all }: { n: number; all?: number }) =>
  n ? <span className="sbt b">{n}</span> : all ? <span className="sbt q">{all}</span> : null;

/** opens the need on a filter or a tab of it */
function needAt(K: App, arg: string) {
  K.go("o01-need", arg);
  /* the need page reads its tab from the address only on a need it was not showing: on the same need, its own tab button is pressed */
  const tab = new URLSearchParams(arg).get("tab") ?? "";
  requestAnimationFrame(() => {
    const b = one(document, `#view [role="tab"][data-s-tab="${CSS.escape(tab)}"]`);
    if (b && b.getAttribute("aria-selected") !== "true") b.click();
  });
}

function Info({ K, x }: { K: App; x: SbNeed }) {
  /* a line to the need itself carries no data-go: the first link that names a screen is the menu's own */
  const need = (arg: string) => ({
      href: address("o01-need", arg),
      onClick: (e: MouseEvent) => {
        e.preventDefault();
        needAt(K, arg);
      }
    }),
    to = (go: string) => ({ "href": address(go), "data-go": go });
  const lines = [
    {
      id: "review",
      icon: "user-check",
      label: "To review",
      v: x.rv,
      waits: x.rv,
      at: need("filter=review&tab=people")
    },
    {
      id: "replies",
      icon: "reply",
      label: "Replies waiting",
      v: x.rp,
      waits: x.rp,
      /* the Inbox opens filtered on this need */
      at: { ...to("o01-inbox"), onClick: () => Object.assign(shared, { O01INBOXNEED: x.n.i }) }
    },
    { id: "people", icon: "users", label: "People", v: O01NEED.count(x.n), waits: 0, at: need("tab=people") },
    { id: "run", icon: "clock", label: "Next run", v: needNext(data(K), x.n), waits: 0, at: to("o01-searches") }
  ];
  return (
    <div className="o01cl-i">
      {lines.map(({ id, icon, label, v, waits, at }) => (
        <a key={id} className="o01cl-k" data-sb-k={id} {...at}>
          <Icon name={icon} size={13} /> {label} <b className={waits ? "b" : ""}>{v}</b>
        </a>
      ))}
    </div>
  );
}

const NeedLine = ({ x, on }: { x: SbNeed; on: boolean }) => (
  <div className={`o01cl-n ${on ? "on" : ""}`} data-sb-n={x.key}>
    <button type="button" className="o01cl-go" data-tip={x.n.need} onClick={() => O01NEED.open(x.key)}>
      <span className={`o01cl-d ${x.dot}`} />
      <span className="t">{x.n.need}</span>
      {on ? null : <Waits n={x.w} />}
    </button>
    <button
      type="button"
      className="o01cl-dots"
      data-sb-dots=""
      aria-haspopup="menu"
      aria-expanded="false"
      aria-label={`Actions on ${x.n.need}`}
      onClick={e => O01NEEDCLOSE.menu(e.currentTarget, x.n)}
    >
      <Icon name="ellipsis" />
    </button>
  </div>
);

function Client({ K, c, open }: { K: App; c: SbClient; open: boolean }) {
  const X = data(K),
    none = c.name === NO_CLIENT,
    turn = () => {
      fold(c.name, !open);
      FRAME.draw();
    };
  return (
    <>
      <div className="o01cl-c" data-exp={open} data-sb-c={c.name}>
        <button
          type="button"
          className="o01cl-tg"
          data-sb-tg=""
          aria-expanded={open}
          aria-label={`Needs of ${c.name}`}
          onClick={turn}
        >
          <Icon name="chevron-right" className="chv" />
        </button>
        <button
          type="button"
          className="o01cl-lk"
          aria-expanded={none ? open : undefined}
          onClick={none ? turn : () => openClient(c.name)}
        >
          {X.real && !none ? <Html html={O01LOGO(K, { client: c.name, tone: "ink" }, "xs")} /> : null}
          <span className="nm">{c.name}</span>
        </button>
        <button
          type="button"
          className="add"
          data-sb-add=""
          data-tip="New need for this client"
          aria-label="New need for this client"
          onClick={() => newNeed(c.name)}
        >
          <Icon name="plus" size={13} />
        </button>
        <Waits n={c.w} all={c.needs.length} />
      </div>
      <div className="o01cl-b" data-sb-b={c.name}>
        <div className="in">
          {c.needs.map(x => (
            <NeedAndInfo key={x.key} K={K} x={x} on={x.n === X.open} />
          ))}
          {c.needs.length ? null : (
            <div className="o01cl-e">
              <b>No need yet</b>
              <button type="button" onClick={() => newNeed(c.name)}>
                New need for this client
              </button>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
const NeedAndInfo = ({ K, x, on }: { K: App; x: SbNeed; on: boolean }) => (
  <>
    <NeedLine x={x} on={on} />
    {on ? <Info K={K} x={x} /> : null}
  </>
);

/** a line under the list while more of it is out of sight */
const fade = (el: HTMLElement) =>
  el.classList.toggle(
    "more",
    el.scrollHeight > el.clientHeight + 2 && el.scrollTop + el.clientHeight < el.scrollHeight - 2
  );

function None({ K }: { K: App }) {
  const X = data(K),
    asked = X.crm?.available ? X.count(X.crm) : 0;
  if (X.real) return <div className="e29-nocl">A client appears here with its first need.</div>;
  return (
    <div className="o01cl-e none">
      <b>No client yet.</b> A client appears here with its first need.
      <br />
      <button type="button" onClick={() => newNeed()}>
        New need
      </button>
      {asked ? (
        <>
          {" · "}
          <button type="button" onClick={() => newNeed()}>
            {asked} open requests in the CRM
          </button>
        </>
      ) : null}
    </div>
  );
}

export function Clients({ K, list }: { K: App; list: SbClient[] }) {
  const box = useRef<HTMLDivElement>(null),
    open = unfolded(list);
  useLayoutEffect(() => {
    if (box.current) box.current.scrollTop = scrolled();
  }, []);
  useLayoutEffect(() => {
    if (box.current) fade(box.current);
  });
  return (
    <div className="o01cl" id="o01cl">
      <div className="o01cl-h">
        <b>
          <button type="button" onClick={() => K.go("o01-clients")}>
            Clients
          </button>
        </b>
        {list.length ? <span className="n">{list.length}</span> : null}
        <span className="sp" />
        {list.length ? (
          <button
            type="button"
            className="ib sm"
            data-sb-new=""
            data-tip="New need"
            aria-label="New need"
            onClick={() => newNeed()}
          >
            <Icon name="plus" />
          </button>
        ) : null}
      </div>
      {list.length ? (
        <div
          ref={box}
          className="o01cl-scr"
          onScroll={e => {
            keepScroll(e.currentTarget.scrollTop);
            fade(e.currentTarget);
          }}
        >
          {list.map(c => (
            <Client key={c.name} K={K} c={c} open={open.has(c.name)} />
          ))}
        </div>
      ) : (
        <None K={K} />
      )}
    </div>
  );
}
