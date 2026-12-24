/** what this tab keeps for a reload; a window that stores nothing opens on the list */
export const tab = {
  get: (key: string) => {
    try {
      return sessionStorage.getItem(`app.inbox.${key}`) || "";
    } catch {
      return "";
    }
  },
  put: (key: string, v: string) => {
    try {
      sessionStorage.setItem(`app.inbox.${key}`, v);
    } catch {
      /* private window: nothing to keep */
    }
  }
};
