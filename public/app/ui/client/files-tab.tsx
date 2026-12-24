/* The Files tab: what is kept for the client in the app. A file opens in the viewer of the need's documents, beside the list. */
import { useEffect, useRef, useState } from "react";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { FileInput } from "@astryxdesign/core/FileInput";
import { List, ListItem } from "@astryxdesign/core/List";
import { Icon } from "../../_kit/react/kit.tsx";
import { Title } from "../../_kit/react/page.tsx";
import { O01NEEDDOC } from "../need-doc.ts";
import { APPBRAND } from "../words.ts";
import { addFiles, bytesOf, download, filesOf, removeFile, sizeSaid, whenAt } from "./files.ts";
import { again } from "./page.ts";
import { keyOf } from "./record.ts";
import type { Visit } from "./types.ts";

export function Files({ v }: { v: Visit }) {
  const { id } = v.rec.client,
    slot = useRef<HTMLDivElement>(null),
    viewer = useRef<ReturnType<typeof O01NEEDDOC.openFiles>>(null),
    [on, setOn] = useState(""),
    [wrong, setWrong] = useState(""),
    [adding, setAdding] = useState(false),
    files = filesOf(id),
    close = () => {
      const now = viewer.current;
      viewer.current = null;
      setOn("");
      now?.destroy();
    },
    open = (key: string) => {
      if (!slot.current) return;
      setOn(key);
      if (viewer.current) return viewer.current.open(key);
      viewer.current = O01NEEDDOC.openFiles({
        id: keyOf(id, 40),
        files: files.map(f => ({ ...f, read: () => bytesOf(id, f) })),
        key,
        slot: slot.current,
        K: v.K,
        onChange: (kind, what) => {
          if (kind === "viewer-open" && typeof what?.key === "string" && what.key) setOn(what.key);
          if (kind === "viewer-close" && viewer.current) close();
        }
      });
    },
    add = async (picked: File | File[] | null) => {
      if (!picked) return;
      setAdding(true);
      close();
      setWrong(await addFiles(v.K, id, [picked].flat()));
      setAdding(false);
      again();
    };
  useEffect(
    () => () => {
      viewer.current?.destroy();
      viewer.current = null;
    },
    []
  );
  return (
    <div className="cl-files">
      <section data-cl2-card="files-tab">
        <Title said={files.length || null}>Files</Title>
        {wrong ? <Banner status="warning" title={wrong} data-cl2r-fnotice="" onDismiss={() => setWrong("")} /> : null}
        {files.length ? (
          <List>
            {files.map(f => (
              <ListItem
                key={f.id}
                data-cl2r-file={f.id}
                isSelected={on === f.id}
                startContent={<Icon name="file-text" />}
                label={f.name}
                description={`${sizeSaid(f.size)} · added by ${f.by || "someone"} · ${whenAt(f.at)}`}
                onClick={() => open(f.id)}
                endContent={
                  <>
                    <Button
                      size="sm"
                      variant="ghost"
                      isIconOnly
                      label={`Download ${f.name}`}
                      icon={<Icon name="download" />}
                      data-tip="Download"
                      data-cl2r-dl=""
                      onClick={async () => setWrong(await download(id, f))}
                    />
                    <Button
                      size="sm"
                      variant="ghost"
                      isIconOnly
                      label={`Remove ${f.name}`}
                      icon={<Icon name="trash-2" />}
                      data-tip={`Remove from ${APPBRAND.name}`}
                      data-cl2r-rm=""
                      onClick={() => {
                        close();
                        removeFile(id, f);
                        again();
                      }}
                    />
                  </>
                }
              />
            ))}
          </List>
        ) : null}
        <FileInput
          label="Add files"
          isLabelHidden
          mode="dropzone"
          isMultiple
          isLoading={adding}
          placeholder="Drop files here, or choose them from this computer"
          value={null}
          onChange={add}
        />
        <small>Files stay in {APPBRAND.name}, up to 5 MB each</small>
      </section>
      <div className="cl-slot" ref={slot} />
    </div>
  );
}
