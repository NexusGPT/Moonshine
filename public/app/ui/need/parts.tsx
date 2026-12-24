/* What the parts of the page of one need share. */
import { Press } from "../../_kit/react/kit.tsx";
import type { App, Need } from "../../../../src/screen-types.ts";

/** what each part of the page gets; `bump` draws the page again when only what is on it changed */
export type PartOf = { K: App; n: Need; bump: () => void };

export const many = (n: number) => n.toLocaleString("en-US");
/** a need with no client yet */
export const noClient = (n: Need) => !n.client || n.client === "No client";

export const ClientLink = ({ n }: { n: Need }) =>
  noClient(n) ? (
    "No client"
  ) : (
    <Press
      label={n.client}
      className="nd-lnk"
      data-go="o01-client"
      data-arg={`client=${encodeURIComponent(n.client)}`}
      data-tip="Open the page of the client"
    >
      {n.client}
    </Press>
  );
