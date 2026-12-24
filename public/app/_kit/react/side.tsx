/* A panel beside the page: what one line of a list holds, as tall as the window and still while the page scrolls. With no
   room beside the page it lies over it, and on a phone it is a sheet from the bottom. */
import "./side.css";
import type { ReactNode } from "react";
import { IconButton } from "@astryxdesign/core/IconButton";
import { Icon } from "./kit.tsx";

/** the screen with its panel; `side` is null while nothing is open */
export const Beside = ({ side, className, children }: { side: ReactNode; className: string; children: ReactNode }) => (
  <div className={`ms-screen ${className} ${side ? "ms-beside" : ""}`}>
    <div className="ms-main">{children}</div>
    {side}
  </div>
);

export function Side(props: {
  label: string;
  mark?: ReactNode;
  title: ReactNode;
  sub?: ReactNode;
  /** beside the button that closes it */
  end?: ReactNode;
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
        <div className="ms-side-b">{props.children}</div>
        {props.footer ? <footer>{props.footer}</footer> : null}
      </aside>
    </>
  );
}
