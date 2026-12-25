/* A window over the page: its title, what scrolls, and the line of buttons that always stays in sight. */
import "./window.css";
import type { ReactNode } from "react";
import { Dialog, DialogHeader, type DialogProps } from "@astryxdesign/core/Dialog";
import { Layout, LayoutContent, LayoutFooter } from "@astryxdesign/core/Layout";

export function Window(props: {
  title: ReactNode;
  sub?: ReactNode;
  width: number;
  className?: string;
  /** false hides it and keeps it, while another window asks something */
  isOpen?: boolean;
  /** "form" keeps what is typed when the page behind is pressed; "required" also ignores Escape */
  purpose?: DialogProps["purpose"];
  /** where it stands, for one that is not in the middle; it is then as tall as the room under `top` */
  position?: { top: number; end: number };
  onClose: () => void;
  footer: ReactNode;
  children: ReactNode;
  /** what the older code and the journeys find it by */
  [hook: `data-${string}`]: string;
}) {
  const { title, sub, width, className, isOpen, purpose, position, onClose, footer, children, ...hooks } = props;
  return (
    <Dialog
      {...hooks}
      isOpen={isOpen ?? true}
      purpose={purpose}
      onOpenChange={onClose}
      width={width}
      position={position}
      maxHeight={position ? `calc(100dvh - ${position.top + 8}px)` : "88dvh"}
      className={`ms-win ${position ? "ms-win-side" : ""} ${className ?? ""}`}
    >
      <Layout
        header={<DialogHeader title={title} subtitle={sub} onOpenChange={onClose} />}
        content={<LayoutContent>{children}</LayoutContent>}
        footer={
          <LayoutFooter hasDivider>
            <div className="ms-win-f">{footer}</div>
          </LayoutFooter>
        }
      />
    </Dialog>
  );
}
