/* What Connections shows of a server's message. An administrator, who is the one who can act on it, reads all of it, with a key
   in it hidden. Anybody else reads the page's own words when it names a setting, a web address or a file; the message goes to
   the console. */

const TECHNICAL =
  /[A-Z][A-Z0-9]*_[A-Z0-9_]+|connector_settings|https?:\/\/|~\/|\.key\b|\/[\w.-]+\/[\w.-]+|environment variable/i;
const KEY = /\b(?:sk|pk)[-_][\w-]{6,}/gi;

export function safeWords(message: unknown, fallback: string, admin: boolean): string {
  const text = String(message || "")
    .trim()
    .replace(KEY, "····");
  if (!text) return fallback;
  if (admin || !TECHNICAL.test(text)) return text;
  console.info(`[app connections] ${text}`);
  return fallback;
}
