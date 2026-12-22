/* The five saved views of the sample CRM (owner's answer on question 28; JOURNEYS J24.3), each a test on one
   person on a given day (`today`, YYYY-MM-DD):
     consultants    the people who work for the agency (kind consultant)
     bench          consultants free today: their mission ended on or before today
     free-60        consultants not free yet whose mission ends within the next 60 days
     in-need        people with a positioning proposed or in interview on an open need
     not-contacted  people with no action (call, mail, meeting, note) in the last 90 days */

/** @import { Entry } from "./files.mjs" */

const DAY = 86_400_000;
const plusDays = (/** @type {string} */ day, /** @type {number} */ n) =>
  new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);

/** @type {{ id: string, label: string, test: (e: Entry, today: string) => boolean }[]} */
export const VIEWS = [
  { id: "consultants", label: "Consultants", test: e => e.kind === "consultant" },
  {
    id: "bench",
    label: "On the bench",
    test: (e, today) => e.kind === "consultant" && !!e.freeFrom && e.freeFrom <= today
  },
  {
    id: "free-60",
    label: "Free within 60 days",
    test: (e, today) =>
      e.kind === "consultant" && !!e.freeFrom && e.freeFrom > today && e.freeFrom <= plusDays(today, 60)
  },
  {
    id: "in-need",
    label: "In a need",
    test: e => e.positionings.some(p => p.need?.state === "open" && (p.state === "proposed" || p.state === "interview"))
  },
  {
    id: "not-contacted",
    label: "Not contacted",
    test: (e, today) => !e.actions.some(a => a.at.slice(0, 10) > plusDays(today, -90))
  }
];
