/* The address of a Salesforce. The secret of a key goes to this address, so only a Salesforce one is accepted, over https.
   A person copies the address of the page they are on: Salesforce shows its screens on one host, its Setup on another, and
   answers the REST API on a third. The part in front is the same on the three ("agency", "agency--uat.sandbox",
   "agency-dev-ed.develop"), so any of them leads to the third.
   connect-window.js writes the same rule once more, as a browser cannot read this file: this one is the one that protects. */

const HOST_RE =
  /^([a-z0-9-]+(?:\.[a-z0-9-]+)?)\.(?:my\.salesforce\.com|my\.salesforce-setup\.com|lightning\.force\.com)$/;

/** The instance address behind any address of a Salesforce the browser shows, "https://<name>.my.salesforce.com"; null for
    anything else. An address typed with no scheme is read as https. */
export function instanceOf(typed: string | null | undefined): string | null {
  const address = (typed ?? "").trim();
  if (!address) return null;
  let u: URL;
  try {
    u = new URL(address.includes("://") ? address : `https://${address}`);
  } catch {
    return null;
  }
  if (u.protocol !== "https:" || u.port || u.username || u.password) return null;
  const name = HOST_RE.exec(u.hostname)?.[1];
  return name ? `https://${name}.my.salesforce.com` : null;
}
