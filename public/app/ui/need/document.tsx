/* The document of a need (need-doc.ts) draws and saves itself, and keeps the notes. It has one element, made with the page of its need and
   kept while the page is drawn again, so that nothing being typed is lost; the Brief shows it. */
import { useLayoutEffect, useRef, useState } from "react";
import { type Detail, O01NEEDDOC } from "../need-doc.ts";
import { O01NEEDPAGE as P } from "../screen-need.ts";
import { isReal } from "./facts.ts";
import { docId } from "./notes-of.ts";
import type { PartOf } from "./parts.tsx";
import * as requests from "./requests.ts";

let held: { key: string; el: HTMLElement; weights: string } | null = null;
/* what the newest drawing of the page does with what the document tells */
let tell: (kind: string, detail?: Detail) => void = () => {};
let onViewer: (open: boolean) => void = () => {};

/** makes the document of the need, and takes away the one of the need before; it waits here while the Brief is not open */
export function KeepDocument({ K, n, bump }: PartOf) {
  const home = useRef<HTMLDivElement>(null),
    X = P.data(K);
  useLayoutEffect(() => {
    tell = (kind, detail) => {
      if (kind === "start") {
        if (held) requests.openSlot(K, X, n, held.el, detail?.way, detail?.slot);
      } else if (kind === "viewer-open" || kind === "viewer-close") onViewer(kind === "viewer-open");
      else if (kind === "notes-all") P.pickTab("notes");
      else {
        if (kind === "criteria" && !n.critMade && !isReal()) {
          n.critMade = true;
          X.save("needs");
        }
        bump();
      }
    };
    const key = [X.needs.indexOf(n), docId(n), n.boId || ""].join("|"),
      { model } = X,
      weights = P.critOwn(n) ? JSON.stringify([model.crit.map(c => c.id), model.S.w]) : "";
    if (held && held.key !== key) {
      O01NEEDDOC.unmount(held.el);
      held.el.remove();
      held = null;
    }
    if (held) {
      const ned: { redrawCrit?: () => void } | undefined = Reflect.get(held.el, "__ned");
      if (held.weights !== weights && !held.el.contains(document.activeElement)) ned?.redrawCrit?.();
      held.weights = weights;
    } else {
      const el = document.createElement("div");
      home.current?.append(el);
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
    }
  });
  return <div hidden ref={home} />;
}

export function Document({ n }: PartOf) {
  const box = useRef<HTMLDivElement>(null),
    [viewer, setViewer] = useState(false),
    said = O01NEEDDOC.state(docId(n));
  useLayoutEffect(() => {
    onViewer = setViewer;
    if (held && held.el.parentElement !== box.current) box.current?.append(held.el);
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
