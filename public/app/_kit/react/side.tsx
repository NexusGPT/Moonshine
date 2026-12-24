/* A panel beside the page: what one line of a list holds, as tall as the window and still while the page scrolls. With no
   room beside the page it lies over it, and on a phone it is a sheet from the bottom. */
import "./side.css";
import type { PointerEvent, ReactNode } from "react";
import { Button } from "@astryxdesign/core/Button";
import { IconButton } from "@astryxdesign/core/IconButton";
import { Icon } from "./kit.tsx";

/** the screen with its panel; `side` is null while nothing is open */
export const Beside = (props: { side: ReactNode; className: string; width?: number | null; children: ReactNode }) => (
  <div
    className={`ms-screen ${props.className} ${props.side ? "ms-beside" : ""}`}
    style={props.width ? { "--side": `${props.width}px` } : undefined}
  >
    <div className="ms-main">{props.children}</div>
    {props.side}
  </div>
);

export function Side(props: {
  label: string;
  mark?: ReactNode;
  title: ReactNode;
  sub?: ReactNode;
  /** beside the button that closes it */
  end?: ReactNode;
  /** a line under the title: marks, and Walk */
  bar?: ReactNode;
  footer?: ReactNode;
  className?: string;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <>
      {/* biome-ignore lint/a11y/noStaticElementInteractions: the keyboard has Escape and the button Close */}
      <div className="ms-scrim" role="presentation" onClick={props.onClose} />
      <aside className={`ms-side ${props.className ?? ""}`} aria-label={props.label}>
        <header>
          {props.mark}
          <div className="ms-side-t">
            <b>{props.title}</b>
            {props.sub ? <small>{props.sub}</small> : null}
          </div>
          {props.end}
          <IconButton
            variant="ghost"
            label="Close"
            tooltip="Close (Esc)"
            icon={<Icon name="x" size={16} />}
            data-ms-close=""
            onClick={props.onClose}
          />
        </header>
        {props.bar ? <div className="ms-side-bar">{props.bar}</div> : null}
        <div className="ms-side-b">{props.children}</div>
        {props.footer ? <footer>{props.footer}</footer> : null}
      </aside>
    </>
  );
}

/** the way through the lines of the list from the panel: where this one stands, the one before and the next, and what opens it whole */
export const Walk = (props: { at: number; of: number; by: (n: number) => void; children?: ReactNode }) => (
  <span className="ms-end">
    {props.at < 0 ? null : (
      <small className="num" data-ms-place="" data-tip="Place in the table as it is sorted and filtered">
        {(props.at + 1).toLocaleString("en-GB")} of {props.of.toLocaleString("en-GB")}
      </small>
    )}
    <Button
      size="sm"
      variant="ghost"
      isIconOnly
      label="Previous"
      icon={<Icon name="chevron-up" />}
      isDisabled={props.at === 0}
      data-tip="Previous  K"
      data-ms-walk="-1"
      onClick={() => props.by(-1)}
    />
    <Button
      size="sm"
      variant="ghost"
      isIconOnly
      label="Next"
      icon={<Icon name="chevron-down" />}
      isDisabled={props.at >= props.of - 1}
      data-tip="Next  J"
      data-ms-walk="1"
      onClick={() => props.by(1)}
    />
    {props.children}
  </span>
);

/** the edge of the panel, to drag it wider or narrower: `keep` takes the width when it is let go */
export function Edge({ keep }: { keep: (width: number) => void }) {
  const width = (e: PointerEvent<HTMLElement>) => {
    const side = e.currentTarget.parentElement?.getBoundingClientRect();
    return side ? Math.round(Math.max(340, Math.min(640, side.right - e.clientX))) : 380;
  };
  return (
    <i
      className="ms-edge"
      aria-hidden="true"
      data-tip="Drag to resize"
      onPointerDown={e => e.currentTarget.setPointerCapture(e.pointerId)}
      onPointerMove={e => {
        if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
        const page = e.currentTarget.closest(".ms-beside");
        if (page instanceof HTMLElement) page.style.setProperty("--side", `${width(e)}px`);
      }}
      onPointerUp={e => keep(width(e))}
    />
  );
}
