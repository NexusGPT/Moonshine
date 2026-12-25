/* "No CRM connected", "The copy stopped.", "No one here yet": what stands in the place of something a screen cannot show, with the
   one thing to do. The words come from not-connected.ts, list-empty.ts and crm-requests.ts; this draws them. */
import "./missing.css";
import type { ReactNode } from "react";
import { Button } from "@astryxdesign/core/Button";
import { EmptyState } from "@astryxdesign/core/EmptyState";
import { Icon } from "../_kit/react/kit.tsx";
import type { Act, Said } from "./not-connected.ts";

const Do = ({ act, small }: { act: Act; small?: boolean }) => (
  <Button
    size={small ? "sm" : undefined}
    variant={small ? "secondary" : "primary"}
    label={act.name ?? act.says}
    icon={act.icon ? <Icon name={act.icon} /> : undefined}
    isLoading={act.busy}
    data-nc-connect={act.connect}
    data-go={act.go}
    data-said-act=""
    onClick={act.press}
  >
    {act.says}
  </Button>
);

/** In the place of a whole list. */
export const SaidBlock = ({ said }: { said: Said }) => (
  <EmptyState
    data-nc=""
    className={`nc-block ${said.tone ?? ""}`}
    icon={<Icon name={said.icon} size={22} />}
    title={said.words}
    actions={said.act ? <Do act={said.act} /> : undefined}
  />
);

/** Beside a count, a draft, a score or a send bar, or above the rows of a list. @param children a button of its own, after the words */
export const SaidLine = ({ said, children }: { said: Said | null; children?: ReactNode }) =>
  said ? (
    <div className={`nc-line ${said.tone ?? ""}`} data-nc="">
      <Icon name={said.kind ? "unplug" : said.icon} className={said.icon === "loader" ? "nc-spin" : ""} />
      <span id={said.kind ? `nc-line-${said.kind}` : undefined}>
        {said.lead ? <b>{said.lead}</b> : null}
        {said.words.slice(said.lead?.length ?? 0)}
      </span>
      {said.act ? <Do act={said.act} small /> : null}
      {children}
    </div>
  ) : null;
