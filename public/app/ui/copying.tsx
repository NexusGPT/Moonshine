/* How the copy of the CRM stands, in the few words every page has for it, and the copy a page started while it runs. The words are
   those of list-empty.ts (listCopy). */
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { ProgressBar } from "@astryxdesign/core/ProgressBar";
import { Icon } from "../_kit/react/kit.tsx";
import type { listCopy } from "./list-empty.ts";
import { SaidLine } from "./missing.tsx";
import "./copying.css";

export type CopyOf = ReturnType<typeof listCopy>;
const dayHour = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });

/**
 * When the CRM was copied, or what went wrong, and "Copy now".
 * @param rows on the page of a list: how many it has
 * @param tip what else there is to know; without it, the day and the hour of the copy
 */
export function CopyAge({ list, rows, tip }: { list: CopyOf; rows?: number; tip?: string }) {
  const { words, at, copy, busy } = list.head(rows);
  if (!words && !copy) return null;
  return (
    <span className="copy-age" data-copy-age="">
      {words ? <small data-tip={tip ?? (at ? `Copied ${dayHour(at)}` : undefined)}>{words}</small> : null}
      {copy ? (
        <Button
          size="sm"
          variant="secondary"
          isIconOnly
          label="Copy now"
          icon={<Icon name="refresh-cw" />}
          isLoading={busy}
          data-tip="Copy now"
          data-copy-now=""
          onClick={copy}
        />
      ) : null}
    </span>
  );
}

/** Over the rows of a list: the copy this page started, else what its last one has to say. */
export function CopyNotice({ list }: { list: CopyOf }) {
  const run = list.running();
  if (!run) return <SaidLine said={list.above()} />;
  return (
    <Banner
      status="info"
      title={run.words}
      data-copying=""
      description={
        <ProgressBar
          label={run.percent == null ? "Copying from the CRM" : `${run.percent}% read`}
          isLabelHidden={run.percent == null}
          value={run.percent ?? 0}
          isIndeterminate={run.percent == null}
        />
      }
      endContent={
        run.stop ? (
          <Button size="sm" variant="secondary" label="Stop" data-copy-stop="" onClick={run.stop} />
        ) : undefined
      }
    />
  );
}
