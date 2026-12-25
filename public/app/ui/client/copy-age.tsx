/* How old the CRM copy is, with "Sync now", and the import that runs. */
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { ProgressBar } from "@astryxdesign/core/ProgressBar";
import { Icon } from "../../_kit/react/kit.tsx";
import { mayStop } from "../crm-copy-state.ts";
import { ago } from "../people/said.ts";
import { copy, percent, start, stop, type On } from "./sync.ts";

export function CopyAge({ on, at = copy.st?.syncedAt, tip }: { on: On; at?: string | null; tip?: string }) {
  if (copy.st?.run && !copy.asking) return null;
  const said = copy.asking
    ? "Reading the CRM"
    : copy.failed
      ? "The sync did not start"
      : at
        ? `Synced with the CRM ${ago(at)}`
        : copy.st
          ? "No CRM import yet"
          : "Reading the CRM";
  return (
    <span className="cl-sync" data-cl-sync="">
      <small data-tip={tip}>{said}</small>
      <Button
        size="sm"
        variant="secondary"
        isIconOnly
        label="Sync now"
        icon={<Icon name="refresh-cw" />}
        isLoading={copy.asking}
        data-tip="Sync now"
        data-cl-syncnow=""
        onClick={() => start("manual", on)}
      />
    </span>
  );
}

export function Importing({ on }: { on: On }) {
  if (!copy.st?.run) return null;
  const done = percent();
  return (
    <Banner
      status="info"
      title="Importing from the CRM"
      data-cl-import=""
      description={
        <ProgressBar
          label={done == null ? "The import starts" : `${done}% read`}
          value={done ?? 0}
          isIndeterminate={done == null}
        />
      }
      endContent={
        mayStop(copy.st.run) ? (
          <Button size="sm" variant="secondary" label="Stop" data-cl-stop="" onClick={() => stop(on)} />
        ) : undefined
      }
    />
  );
}
