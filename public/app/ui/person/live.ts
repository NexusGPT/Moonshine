/* The files, the CV, the photo and the full info of a person answer later than the page is drawn, on whichever screen shows them:
   changed() draws every part that reads them again (parts.tsx, useAnswers). */
const heard = new Set<() => void>();
let version = 0;
export const listen = (f: () => void) => {
  heard.add(f);
  return () => {
    heard.delete(f);
  };
};
export const answers = () => version;
export function changed() {
  version++;
  for (const f of [...heard]) f();
}
