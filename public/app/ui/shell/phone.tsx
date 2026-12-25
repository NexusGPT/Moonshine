/* The frame on a phone (a window of 760 px or less): the bar at the foot with four places and "More", and the two sheets that
   come up from the foot. Astryx has no bar for the foot of a phone, so it is drawn here; the sheets are its BottomSheet, which
   a swipe down, Escape and a tap outside close, and which gives the focus back. */
import { useLayoutEffect } from "react";
import { createPortal } from "react-dom";
import { BottomSheet } from "@astryxdesign/core/BottomSheet";
import { Button } from "@astryxdesign/core/Button";
import type { App } from "../../../../src/screen-types.ts";
import { APPBRAND } from "../words.ts";
import { address } from "../../_kit/app.ts";
import { Html, Icon, Press } from "../../_kit/react/kit.tsx";
import { Account } from "./account.tsx";
import { FRAME, show } from "./frame.ts";
import { actLabel, fit, mainOf, others, pageName, parent, TOP } from "./phone-top.ts";
import { current, menu, Pages, SearchButton } from "./side.tsx";

const BAR = ["o01-home", "o01-needs", "o01-people", "o01-inbox"];
const sheet = (name: "more" | "acts") => ({
  isOpen: FRAME.sheet === name,
  onOpenChange: (on: boolean) => {
    if (on || FRAME.sheet === name) show({ sheet: on ? name : "" });
  }
});

const drawing = (el: Element) => <Html html={el.querySelector("svg,.ic")?.outerHTML ?? ""} />;

/** what the phone adds to the top bar, before the page's crumbs and after its actions */
function Top() {
  const up = parent(),
    main = mainOf(),
    { logo, name } = APPBRAND || {};
  useLayoutEffect(fit);
  if (!TOP.lead || !TOP.acts) return null;
  return (
    <>
      {createPortal(
        <>
          {up ? (
            <Press label={`Back to ${up.textContent.trim()}`} className="o01tb-back" onClick={() => parent()?.click()}>
              <Icon name="arrow-left" size={20} />
            </Press>
          ) : (
            <span className="o01tb-mark">
              {logo ? (
                <img src={logo} alt={name} />
              ) : (
                <span className="logo mark" data-brand-mark="" aria-hidden="true" />
              )}
            </span>
          )}
          <b className="o01tb-name">{pageName()}</b>
        </>,
        TOP.lead
      )}
      {createPortal(
        <>
          {main ? (
            <Button
              variant="primary"
              label={actLabel(main)}
              icon={drawing(main)}
              className="o01tb-main"
              data-o01tb-main=""
              onClick={() => mainOf()?.click()}
            />
          ) : null}
          {others().length ? (
            <Button
              isIconOnly
              label="More actions"
              icon={<Icon name="ellipsis-vertical" />}
              className="o01tb-more"
              data-o01tb-acts=""
              aria-haspopup="dialog"
              onClick={() => show({ sheet: "acts" })}
            />
          ) : null}
        </>,
        TOP.acts
      )}
    </>
  );
}

export function Phone({ K }: { K: App }) {
  const pages = menu(K).flatMap(([, all]) => all),
    more = FRAME.sheet === "more";
  return (
    <>
      <Top />
      <nav className="o01bb" aria-label="Places">
        {BAR.flatMap(go => pages.filter(p => p.go === go)).map(({ go, label, icon, n }) => {
          const on = current(K) === go;
          return (
            <a
              key={go}
              className={`o01bb-i ${on ? "on" : ""}`}
              data-go={go}
              href={address(go)}
              aria-current={on ? "page" : undefined}
            >
              <span className="o01bb-ic">
                <Icon name={icon} size={22} />
                {n ? <span className="cnt">{n}</span> : null}
              </span>
              <span className="o01bb-t">{label}</span>
            </a>
          );
        })}
        <Press
          label="More"
          className={`o01bb-i ${more ? "on" : ""}`}
          data-bb-more=""
          aria-haspopup="dialog"
          aria-expanded={more}
          onClick={() => show({ sheet: more ? "" : "more" })}
        >
          <Icon name="ellipsis" size={22} />
          <span className="o01bb-t">More</span>
        </Press>
      </nav>
      <BottomSheet {...sheet("more")} label="Menu" height="hug" padding={3} className="ms-sheet ms-more">
        <nav className="side" aria-label="Menu">
          <SearchButton K={K} />
          <Pages K={K} skip={BAR} />
          <Account K={K} wide />
        </nav>
      </BottomSheet>
      <BottomSheet {...sheet("acts")} label="More actions" height="hug" padding={3} className="ms-sheet">
        {FRAME.sheet === "acts"
          ? others().map(b => (
              <Press
                key={actLabel(b)}
                label={actLabel(b)}
                className="o01ps-i"
                onClick={() => {
                  show({ sheet: "" });
                  if (b.isConnected) b.click();
                }}
              >
                {drawing(b)}
                <span>{actLabel(b)}</span>
              </Press>
            ))
          : null}
      </BottomSheet>
    </>
  );
}
