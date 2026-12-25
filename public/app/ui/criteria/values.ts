/* The values of a search field on one line. */
export const valuesSaid = (inc: string[], exc: string[] = []) => [...inc, ...exc.map(v => `not ${v}`)].join(", ");
