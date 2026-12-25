/* The frame on a phone (a window of 760 px or less): the bar at the foot with four places and "More", and the two sheets that
   come up from the foot. Astryx has no bar for the foot of a phone, so it is drawn here; the sheets are its BottomSheet, which
   a swipe down, Escape and a tap outside close, and which gives the focus back. */
import { BottomSheet } from "@astryxdesign/core/BottomSheet";
import type { App } from "../../../../src/screen-types.ts";
import { Html, Icon } from "../../_kit/react/kit.tsx";
import { Account } from "./account.tsx";
import { FRAME, show } from "./frame.ts";
import { actLabel, others } from "./phone-top.ts";
import { current, menu, Pages, SearchButton } from "./side.tsx";
import { address } from "../../_kit/app.ts";

const BAR = ["o01-home", "o01-needs", "o01-people", "o01-inbox"];
const sheet = (name: "more" | "acts") => ({
  isOpen: FRAME.sheet === name,
  onOpenChange: (on: boolean) => {
    if (on || FRAME.sheet === name) show({ sheet: on ? name : "" });
  }
});

export function Phone({ K }: { K: App }) {
  const pages = menu(K).flatMap(([, all]) => all),
    more = FRAME.sheet === "more";
  return (
    <>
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
        <button
          type="button"
          className={`o01bb-i ${more ? "on" : ""}`}
          data-bb-more=""
          aria-haspopup="dialog"
          aria-expanded={more}
          onClick={() => show({ sheet: more ? "" : "more" })}
        >
          <Icon name="ellipsis" size={22} />
          <span className="o01bb-t">More</span>
        </button>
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
              <button
                key={actLabel(b)}
                type="button"
                className="o01ps-i"
                onClick={() => {
                  show({ sheet: "" });
                  if (b.isConnected) b.click();
                }}
              >
                <Html html={b.querySelector("svg,.ic")?.outerHTML ?? ""} />
                <span>{actLabel(b)}</span>
              </button>
            ))
          : null}
      </BottomSheet>
    </>
  );
}
