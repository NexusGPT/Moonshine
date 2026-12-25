/* A note's text as HTML, each file it names a link to that file. */
export function linkFiles(text: unknown, files: { id: string; name: string }[], esc: (s: unknown) => string) {
  const named = files.filter(f => f.name);
  if (!named.length) return esc(text);
  /* the longest name first, in one pass: "CV.pdf" is not looked for again inside "Anna CV.pdf" */
  const names = named
    .map(f => f.name.replace(/[\\^$.*+?()[\]{}|]/g, "\\$&"))
    .sort((a, b) => b.length - a.length)
    .join("|");
  return String(text ?? "")
    .split(new RegExp(`(${names})`))
    .map((part, i) =>
      i % 2
        ? `<a class="ned-nf" data-ned-nfile="${esc(named.find(f => f.name === part)?.id)}" tabindex="0">${esc(part)}</a>`
        : esc(part)
    )
    .join("");
}
