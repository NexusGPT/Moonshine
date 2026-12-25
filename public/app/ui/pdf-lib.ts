/* The PDF reader (pdfjs-dist), loaded the first time a PDF is near. The legacy build: the other one needs the newest browsers.
   Its worker and the two decoders of scanned pages (JPEG 2000, JBIG2), which it asks for by name, are files of the build. */
import * as pdfjs from "pdfjs-dist/legacy/build/pdf.mjs";

pdfjs.GlobalWorkerOptions.workerSrc = new URL(
  "../../../node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs",
  import.meta.url
).href;
const DECODERS: { [filename: string]: string } = {
  "openjpeg.wasm": new URL("../../../node_modules/pdfjs-dist/wasm/openjpeg.wasm", import.meta.url).href,
  "jbig2.wasm": new URL("../../../node_modules/pdfjs-dist/wasm/jbig2.wasm", import.meta.url).href
};

class Decoders {
  async fetch({ filename }: { filename: string }) {
    const at = DECODERS[filename];
    const r = at ? await fetch(at) : null;
    if (!r?.ok) throw new Error(`the PDF reader has no file ${filename}`);
    return new Uint8Array(await r.arrayBuffer());
  }
}

export const openPdf = (data: Uint8Array) =>
  pdfjs.getDocument({ data, BinaryDataFactory: Decoders, useWorkerFetch: false }).promise;
export const transform: (a: number[], b: number[]) => number[] = pdfjs.Util.transform;
