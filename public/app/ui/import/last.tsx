/* The line above People, for the day an import can be undone: a window closed by mistake does not cost the undo. */
import { useEffect, useState } from "react";
import type { LastImport } from "../../../../src/contracts/import.ts";
import { O01COPY } from "../copy.ts";
import { SaidLine } from "../missing.tsx";
import type { Said } from "../not-connected.ts";
import { addedSaid, undoImport } from "./undo.ts";

const last = (): Promise<LastImport | null> =>
  fetch("/api/v3/import/last", { credentials: "same-origin" })
    .then(async r => (r.ok ? (await r.json()).last : null))
    .catch(() => null);

export function LastImportLine() {
  const [one, setOne] = useState<LastImport | null>(null),
    [said, setSaid] = useState<Said | null>(null),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    if (O01COPY.mode !== "real") return;
    let here = true;
    const read = () => {
      setSaid(null);
      void last().then(l => here && setOne(l));
    };
    read();
    document.addEventListener("app:imported", read);
    return () => {
      here = false;
      document.removeEventListener("app:imported", read);
    };
  }, []);
  const act = one && {
    says: "Undo",
    name: "Undo the import",
    busy,
    press: async () => {
      if (busy) return;
      setBusy(true);
      const end = await undoImport(one.id);
      setBusy(false);
      if ("said" in end) return setSaid({ icon: "check", words: end.said });
      if (end.over) setOne(null);
      setSaid({ icon: "triangle-alert", tone: "bad", words: end.failed });
    }
  };
  const failed = said?.tone === "bad";
  if (said) return <SaidLine said={failed && act ? { ...said, act } : said} />;
  return one && act ? <SaidLine said={{ icon: "file-up", words: `${addedSaid(one)} from ${one.file}`, act }} /> : null;
}
