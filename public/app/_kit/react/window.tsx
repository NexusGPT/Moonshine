/* A window over the page: its title, what scrolls, and the line of buttons that always stays in sight. */
import "./window.css";
import type { ReactNode } from "react";
import { Dialog, DialogHeader } from "@astryxdesign/core/Dialog";
import { Layout, LayoutContent, LayoutFooter } from "@astryxdesign/core/Layout";

export function Window(props: {
  title: string;
  sub?: ReactNode;
  width: number;
  className?: string;
  /** false hides it and keeps it, while another window asks something */
  isOpen?: boolean;
  /** "form" keeps what is typed when the page behind is pressed */
  purpose?: "form";
  onClose: () => void;
  footer: ReactNode;
  children: ReactNode;
  /** what the older code and the journeys find it by */
  [hook: `data-${string}`]: string;
}) {
  const { title, sub, width, className, isOpen, purpose, onClose, footer, children, ...hooks } = props;
  return (
    <Dialog
      {...hooks}
      isOpen={isOpen ?? true}
      purpose={purpose}
      onOpenChange={onClose}
      width={width}
      maxHeight="88dvh"
      className={`ms-win ${className ?? ""}`}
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
