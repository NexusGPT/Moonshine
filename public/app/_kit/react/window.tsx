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
  onClose: () => void;
  footer: ReactNode;
  children: ReactNode;
}) {
  return (
    <Dialog
      isOpen={props.isOpen ?? true}
      onOpenChange={props.onClose}
      width={props.width}
      maxHeight="88dvh"
      className={`ms-win ${props.className ?? ""}`}
    >
      <Layout
        header={<DialogHeader title={props.title} subtitle={props.sub} onOpenChange={props.onClose} />}
        content={<LayoutContent>{props.children}</LayoutContent>}
        footer={
          <LayoutFooter hasDivider>
            <div className="ms-win-f">{props.footer}</div>
          </LayoutFooter>
        }
      />
    </Dialog>
  );
}
