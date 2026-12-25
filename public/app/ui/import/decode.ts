/* The text of a dropped file, from its bytes, or why it is refused. The name of the file proves nothing, so its first bytes say what
   it is. Nobody is asked about an encoding: UTF-8, what an older spreadsheet writes (Windows-1252) and its "Unicode text" (UTF-16)
   are told apart here. Pure. */

/** The largest file, in bytes. The server reads no longer text either (src/contracts/import.ts). */
export const MAX_BYTES = 5 * 1024 * 1024;
export const TOO_BIG = "This file is over 5 MB.";
const EMPTY = "This file is empty.";
const EXCEL = "This is an Excel file. Save it as CSV, then drop it here.";
const NOT_CSV = "This file is not a CSV file.";

const starts = (bytes: Uint8Array, ...first: number[]) => first.every((b, i) => bytes[i] === b);
/** Whether nearly every second byte is 0 from `from`: Latin letters in UTF-16 without its mark. */
function halfZero(bytes: Uint8Array, from: number) {
  const first = bytes.subarray(0, 200),
    half = first.filter((_, i) => i % 2 === from);
  return first.length >= 4 && half.filter(b => b === 0).length >= half.length * 0.9;
}
function encodingOf(bytes: Uint8Array) {
  if (starts(bytes, 0xff, 0xfe)) return "utf-16le";
  if (starts(bytes, 0xfe, 0xff)) return "utf-16be";
  if (halfZero(bytes, 1)) return "utf-16le";
  return halfZero(bytes, 0) ? "utf-16be" : "utf-8";
}

export function decode(bytes: Uint8Array): { text: string; refused?: undefined } | { refused: string } {
  if (!bytes.length) return { refused: EMPTY };
  if (starts(bytes, 0x50, 0x4b, 0x03, 0x04) || starts(bytes, 0xd0, 0xcf, 0x11, 0xe0)) return { refused: EXCEL };
  const encoding = encodingOf(bytes);
  let text: string;
  try {
    /* stream: a file cut in the middle of a letter is read up to there */
    text = new TextDecoder(encoding, { fatal: encoding === "utf-8" }).decode(bytes, { stream: true });
  } catch {
    text = new TextDecoder("windows-1252").decode(bytes);
  }
  if (text.includes("\0")) return { refused: NOT_CSV };
  return text.trim() ? { text } : { refused: EMPTY };
}
