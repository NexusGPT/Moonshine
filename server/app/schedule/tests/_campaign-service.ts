/* A stand-in for a messaging service that runs campaigns itself: it holds what a real one holds (its campaigns, their status and
   people) and writes down what it is asked. Invented data only. */
import assert from "node:assert/strict";
import type { SequenceMessaging } from "../sequences.ts";

export type Camp = {
  id: string;
  status: string;
  accountId?: string;
  metadata?: { [key: string]: string };
  people: { id: string; person: string; status: string }[];
};
/** What the stand-in is asked: the fields the tests read. */
export type Call = {
  key: string;
  status?: string;
  schedule: { days?: string[]; [field: string]: unknown };
  people: { person: string }[];
};
export const service = (live = true) => {
  const asked: [string, Call][] = [],
    campaigns = new Map<string, Camp>(),
    keys = new Map<string, string>(),
    ask = (fn, f) => async x => {
      asked.push([fn, x]);
      return f(x);
    },
    camp = (id: string) => {
      const c = campaigns.get(id);
      assert.ok(c);
      return c;
    };
  const base = {
    asked,
    campaigns,
    on: live,
    live: async (): Promise<{ live: boolean }> => ({ live: S.on }),
    channels: async () => [
      { id: "network", label: "n" },
      { id: "invitation", label: "i" }
    ],
    send: async () => {
      throw new Error("the timer sent a step itself");
    },
    ensureClient: ask("ensureClient", () => ({ id: "cli_1" })),
    ensureRole: ask("ensureRole", () => ({ id: "rol_1" })),
    startCampaign: ask("startCampaign", x => {
      let id = keys.get(x.key);
      if (!id) {
        id = `cmp_${keys.size + 1}`;
        keys.set(x.key, id);
        campaigns.set(id, { id, status: "active", accountId: x.accountId, metadata: x.metadata, people: [] });
      }
      return { id, status: camp(id).status };
    }),
    readCampaign: ask("readCampaign", ({ campaignId }) => ({
      id: campaignId,
      status: camp(campaignId).status
    })),
    setCampaignStatus: ask("setCampaignStatus", ({ campaignId, status }) => {
      camp(campaignId).status = status;
      return { id: campaignId, status };
    }),
    findCampaigns: ask("findCampaigns", ({ metadata }) => ({
      campaigns: [...campaigns.values()]
        .filter(c => Object.entries(metadata).every(([k, v]) => c.metadata?.[k] === v))
        .map(c => ({ id: c.id, status: c.status, metadata: c.metadata ?? {} }))
    })),
    listPeople: ask("listPeople", ({ campaignId }) => ({
      people: camp(campaignId).people.map(x => ({
        id: x.id,
        person: x.person,
        active: x.status === "active",
        done: 0,
        state: x.status === "active" ? "going" : "ended",
        reason: x.status === "active" ? null : "taken out of the campaign",
        joinedAt: "2026-12-08T10:00:00.000Z"
      }))
    })),
    addPeople: ask("addPeople", ({ campaignId, people }) => {
      const c = camp(campaignId);
      return {
        added: people.map(x => {
          const e = { id: `enr_${c.people.length}`, person: x.person, status: "active" };
          c.people.push(e);
          return { id: e.id, person: e.person };
        }),
        skipped: []
      };
    }),
    removePerson: ask("removePerson", ({ campaignId, personId }) => {
      const person = camp(campaignId).people.find(x => x.id === personId);
      assert.ok(person);
      person.status = "stopped";
      return { id: personId, status: "stopped" };
    })
  };
  /* a campaign the service holds already, as an earlier run made it */
  const hold = (
    id: string,
    status: string,
    people: [string, string, string?][] = [],
    metadata: { [key: string]: string } = { sequence: "s1", key: "k-earlier" }
  ) =>
    campaigns.set(id, {
      id,
      status,
      accountId: "acc-li-1",
      metadata,
      people: people.map(([pid, person, st = "active"]) => ({ id: pid, person, status: st }))
    });
  const later: { setDailyLimits?: SequenceMessaging["setDailyLimits"] } = {};
  const S = { ...base, hold, ...later };
  return S;
};
