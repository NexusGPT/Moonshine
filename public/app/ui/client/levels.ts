/* How strong the relationship with a client is, the strongest first; the CRM copy works out the level. */
export const LEVELS: { [level: string]: { word: string; bars: number } } = {
  top: { word: "Top", bars: 4 },
  strong: { word: "Strong", bars: 3 },
  average: { word: "Average", bars: 2 },
  low: { word: "Low", bars: 1 },
  none: { word: "No request in 12 months", bars: 0 }
};
