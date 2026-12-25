/* The app's frame, drawn by React into #side beside the screens: the side bar or the phone's bar, the search box and the list
   of the keyboard shortcuts. It is drawn again after every move, click and key, as the screens change what it shows. */
import "@astryxdesign/core/astryx.css";
import "./side.css";
import "./tree.css";
import { lazy, Suspense } from "react";
import type { App } from "../../../../src/screen-types.ts";
import { APP } from "../../_kit/app.ts";
import { openView } from "../../_kit/react/view.ts";
import { must } from "../dom.ts";
import { FRAME } from "./frame.ts";
import { PHONE, start as startTop } from "./phone-top.ts";
import { Search, Shortcuts } from "./search.tsx";
import { Side } from "./side.tsx";

/* the phone's bar and sheets load on a phone only */
const Phone = lazy(() => import("./phone.tsx").then(m => ({ default: m.Phone })));

function Frame({ K }: { K: App }) {
  return (
    <>
      {PHONE.matches ? (
        <Suspense fallback={null}>
          <Phone K={K} />
        </Suspense>
      ) : (
        <Side K={K} />
      )}
      <Search K={K} />
      <Shortcuts K={K} />
    </>
  );
}

export function mount() {
  const view = openView(must(document, "#side", HTMLElement), Frame);
  FRAME.draw = () => view.draw(APP, "");
  startTop();
  const later = () => setTimeout(FRAME.draw);
  for (const ev of ["click", "keyup"]) document.addEventListener(ev, later);
  window.addEventListener("app:team", FRAME.draw);
  FRAME.draw();
}
