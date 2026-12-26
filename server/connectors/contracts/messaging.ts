/* The messaging contract: send() and listThreads(); optional channels(), live(), repliedSince(), connectedWith(), reply(), optOut() and listOf(); for
   a service that signs each member in on its own page and keeps what happened: signInLink(), readSignInLink() and events();
   for one that runs campaigns of steps itself: ensureClient(), ensureRole(), startCampaign(), addPeople(),
   setCampaignStatus(), removePerson(). A connector sends nothing for real unless the server's live switch is on: by
   default send() answers state "dry-run". Guide: docs/connectors/messaging.md. */

import { z } from "zod";
import { contract, id, isoTime } from "./_shapes.ts";

/* The dry-run text (docs/CONTRACT.md "Dry-run text"): the one copy of the words a screen shows for a message that
   was not sent because real sending is off. */
export const DRY_RUN_TEXT =
  "Dry run: nothing was sent. Real sending is off on this server; whoever runs the server turns it on.";

export const thread = z
  .object({
    id,
    with: z.string().min(1),
    channel: z.string().min(1),
    last: z.object({ at: isoTime, from: z.enum(["me", "them"]), text: z.string() }).strict()
  })
  .strict();

/* One thing that happened at the service. reply: a message a person sent to an account, with the address it is matched by
   optOut when they asked not to be contacted again, meaning, what the service read in it (absent: not read, or unsure), and sent, the
   messages the service itself sent into that thread (a campaign's steps; id as reply() answers it), never what the member wrote elsewhere; reply-unread: a reply the service named that could not be read
   yet (to be asked again: whether it asks not to be contacted is not known); account: the state of an account now (the core's connection
   states); campaign-person: a person of a campaign moved: the steps done, whether they accepted the invitation (accepted; absent: not known), and whether they still go, replied, or ended
   and why (reason "said no": they asked not to be written to); send: a message this app sent (messageId as reply() or send() answered it): it went, it waits, it
   failed or whether it went is not known, and why, in words for its sender; other: anything else, by the service's name for it. */
/** What a person meant by a reply, when the service reads it. */
export const MEANINGS = [
  "interested",
  "later",
  "constraint",
  "referral",
  "elsewhere",
  "wrong-person",
  "declined",
  "opt-out",
  "automatic"
] as const;
export const event = z.discriminatedUnion("type", [
  z
    .object({
      id,
      at: isoTime,
      type: z.literal("reply"),
      accountId: id,
      threadId: id,
      messageId: id,
      from: z.object({ name: z.string().nullable(), profileUrl: z.string().nullable() }).strict(),
      text: z.string(),
      optOut: z.boolean(),
      meaning: z.enum(MEANINGS).optional(),
      sent: z.array(z.object({ id, at: isoTime, text: z.string() }).strict()).optional()
    })
    .strict(),
  z
    .object({
      id,
      at: isoTime,
      type: z.literal("account"),
      accountId: id,
      state: z.enum(["connected", "not connected", "stopped", "out of date"]),
      reason: z.string().nullable(),
      linkId: id.optional()
    })
    .strict(),
  z
    .object({
      id,
      at: isoTime,
      type: z.literal("reply-unread"),
      accountId: id,
      threadId: id,
      messageId: id,
      from: z.object({ name: z.string().nullable(), profileUrl: z.string().nullable() }).strict()
    })
    .strict(),
  z
    .object({
      id,
      at: isoTime,
      type: z.literal("campaign-person"),
      campaignId: id,
      personId: id,
      done: z.number().int().min(0),
      state: z.enum(["going", "replied", "ended"]),
      reason: z.string().nullable(),
      accepted: z.boolean().optional()
    })
    .strict(),
  z
    .object({
      id,
      at: isoTime,
      type: z.literal("send"),
      accountId: id,
      messageId: id,
      state: z.enum(["sent", "waiting", "failed", "unknown"]),
      reason: z.string().nullable()
    })
    .strict(),
  z.object({ id, at: isoTime, type: z.literal("other"), name: z.string() }).strict()
]);

const step = z.discriminatedUnion("type", [
  z.object({ type: z.literal("invitation") }).strict(),
  z.object({ type: z.literal("message"), text: z.string().min(1), delayHours: z.number().int().min(0) }).strict()
]);
const moved = z.object({ id, status: z.string().min(1) }).strict();
/* Starting, filling or resuming a campaign sends messages: with real sending off it asks nothing and answers as a dry-run
   send does. A pause, a stop and a removal only send less, so they always go. */
const dryRun = z.object({ id, state: z.literal("dry-run") }).strict();
/* the hours a campaign sends in: the days, and from start to end in the time zone */
const SCHEDULE = z
  .object({
    timezone: z.string().min(1),
    days: z
      .array(z.enum(["mon", "tue", "wed", "thu", "fri", "sat", "sun"]))
      .min(1)
      .max(7),
    start: z.string().regex(/^\d{2}:\d{2}$/),
    end: z.string().regex(/^\d{2}:\d{2}$/)
  })
  .strict();
const KEYLESS = "; not-connected with no key";
/* the caller's own key of a role or a campaign: asked again with it, the same one is answered, never a second */
const KEY = z
  .string()
  .min(8)
  .max(255)
  .regex(/^[\x21-\x7e]+$/);
const GATED = "; it sends, so with real sending off it asks nothing and answers dry-run";

const spec = contract({
  kind: "messaging",
  functions: {
    send: {
      required: true,
      input: z
        .object({
          channel: z.string().min(1),
          to: z.string().min(1),
          text: z.string().min(1),
          subject: z
            .string()
            .min(1)
            .regex(/^[^\r\n]*$/, "a subject is one line")
            .optional(),
          account: z.string().min(1).optional()
        })
        .strict(),
      output: z.object({ id, state: z.enum(["sent", "dry-run"]) }).strict(),
      example: { channel: "email", to: "ines.vandaal@example.test", text: "Invented message for a contract test." },
      words:
        "send one message; subject: of an e-mail (without one, its first line); answers dry-run when real sending is off; rate-limited: the account is at a limit and nothing went, the caller asks again later"
    },
    listThreads: {
      required: true,
      input: z.object({ since: isoTime.optional() }).strict(),
      output: z.object({ threads: z.array(thread) }).strict(),
      example: {},
      words: "the conversations, newest first"
    },
    channels: {
      required: false,
      input: z.object({}).strict(),
      output: z.array(
        z
          .object({
            id: z.string().min(1),
            label: z.string().min(1),
            logo: z.object({ box: z.string(), paths: z.array(z.array(z.string())) }).optional()
          })
          .strict()
      ),
      example: {},
      words: "optional: the channels this connector sends on (email, a network's messages)"
    },
    live: {
      required: false,
      input: z.object({}).strict(),
      output: z.object({ live: z.boolean() }).strict(),
      example: {},
      words:
        "optional: whether a send goes for real now (real sending is on); a connector without it sends dry runs only"
    },
    repliedSince: {
      required: false,
      input: z
        .object({
          channel: z.string().min(1),
          to: z.string().min(1),
          since: isoTime,
          account: z.string().min(1).optional()
        })
        .strict(),
      output: z.object({ replied: z.boolean() }).strict(),
      example: { channel: "email", to: "ines.vandaal@example.test", since: "2026-12-01T09:00:00.000Z" },
      words:
        "optional: whether the person `to` wrote back on this channel since a time; not-connected when the connector has no key or no sign-in yet"
    },
    connectedWith: {
      required: false,
      input: z.object({ to: z.string().min(1), account: z.string().min(1).optional() }).strict(),
      output: z.object({ connected: z.boolean(), invited: z.boolean().optional() }).strict(),
      example: { to: "https://www.linkedin.com/in/inv-ines-vandaal" },
      words:
        "optional: whether the person `to` is a connection of the account on the network now (an invitation accepted), and whether an invitation of the account to them waits (invited); not-connected when the connector has no key or no sign-in yet"
    },
    reply: {
      required: false,
      input: z.object({ account: id, threadId: id, text: z.string().min(1), key: KEY }).strict(),
      output: z.object({ id, state: z.enum(["sent", "dry-run"]) }).strict(),
      example: {
        account: "account-invented",
        threadId: "thread-invented",
        text: "Invented answer for a contract test.",
        key: "reply-invented-key-0001"
      },
      words: `optional: one message into a thread of the member's own account (threadId: the service's thread a reply event named), sent from that account only; asked again with the same key, the same message, never a second${GATED}${KEYLESS}`
    },
    optOut: {
      required: false,
      input: z.object({ person: z.string().min(1).max(300) }).strict(),
      /* list: the list this very send went to, as listOf() names lists (the key it used), when the connector has lists */
      output: z
        .object({
          id,
          list: z
            .string()
            .min(6)
            .max(64)
            .regex(/^[0-9a-f]+$/)
            .optional()
        })
        .strict(),
      example: { person: "https://www.linkedin.com/in/invented-person" },
      words: `optional: a person, by their profile address, on the team's own do-not-contact list at the service: this team's list only, never another company's; asked again, the entry already there; it sends nothing, so it goes with real sending off; the core never takes anyone off it${KEYLESS}`
    },
    listOf: {
      required: false,
      input: z.object({}).strict(),
      output: z
        .object({
          id: z
            .string()
            .min(6)
            .max(64)
            .regex(/^[0-9a-f]+$/)
        })
        .strict(),
      example: {},
      words: `optional: the do-not-contact list optOut() writes to now, as a short fingerprint of what chooses it (the key: never the key itself); no request. A person sent to one list is sent again when it changes (another key, another team's list)${KEYLESS}`
    },
    signInLink: {
      required: false,
      input: z.object({ member: id, accountId: id.optional() }).strict(),
      output: z.object({ id, url: z.string().regex(/^https:\/\//), expiresAt: isoTime }).strict(),
      example: { member: "member-invented" },
      words:
        "optional: a link where a member signs in their own account (accountId: that account again), with no address of this app called back; not-found when that account is not there any more; not-connected with no key"
    },
    readSignInLink: {
      required: false,
      input: z.object({ id }).strict(),
      output: z.object({ state: z.enum(["pending", "used", "expired"]), accountId: id.nullable() }).strict(),
      example: { id: "link-invented" },
      words: "optional: whether a sign-in link was used, and the account it signed in; not-connected with no key"
    },
    events: {
      required: false,
      input: z.object({ after: id.optional() }).strict(),
      output: z.object({ events: z.array(event), after: id.nullable(), more: z.boolean() }).strict(),
      example: {},
      words:
        "optional: one page of what happened after the event `after`, oldest first; `after` of the answer is the one to ask with next; not-connected with no key"
    },
    ensureClient: {
      required: false,
      input: z.object({ name: z.string().min(1).max(200) }).strict(),
      output: z.object({ id }).strict(),
      example: { name: "Invented Client" },
      words: `optional: the client of this name at the service, made when it has none${KEYLESS}`
    },
    ensureRole: {
      required: false,
      input: z
        .object({
          clientId: id,
          title: z.string().min(1),
          description: z.string().min(1),
          mustHaves: z.array(z.string().min(1)).min(1).max(20),
          important: z.array(z.string().min(1)).max(20).optional(),
          niceToHave: z.array(z.string().min(1)).max(20).optional(),
          key: KEY
        })
        .strict(),
      output: z.object({ id }).strict(),
      example: {
        clientId: "client-invented",
        title: "Invented planner",
        description: "An invented role.",
        mustHaves: ["Invented must-have"],
        key: "role-invented-key-0001"
      },
      words: `optional: a role at a client; asked again with the same key and values, the same role${KEYLESS}`
    },
    startCampaign: {
      required: false,
      input: z
        .object({
          roleId: id,
          accountId: id,
          name: z.string().min(1).max(200),
          steps: z.array(step).min(1).max(11),
          schedule: SCHEDULE.optional(),
          key: KEY,
          metadata: z.record(z.string().min(1).max(40), z.string().max(500)).optional()
        })
        .strict(),
      output: z.union([moved, dryRun]),
      example: {
        roleId: "role-invented",
        accountId: "account-invented",
        name: "Invented campaign",
        steps: [{ type: "invitation" }, { type: "message", text: "Invented hello.", delayHours: 24 }],
        key: "campaign-invented-key-01"
      },
      words: `optional: a campaign of steps for a role, sent from the member's own account (accountId); asked again with the same key and values, the same campaign; metadata kept with it${GATED}${KEYLESS}`
    },
    addPeople: {
      required: false,
      input: z
        .object({
          campaignId: id,
          people: z
            .array(
              z.object({ person: z.string().min(1), variables: z.record(z.string(), z.string()).optional() }).strict()
            )
            .min(1)
            .max(500)
        })
        .strict(),
      output: z.union([
        z
          .object({
            added: z.array(z.object({ id, person: z.string() }).strict()),
            skipped: z.array(z.object({ person: z.string(), reason: z.string() }).strict())
          })
          .strict(),
        dryRun
      ]),
      example: { campaignId: "campaign-invented", people: [{ person: "https://www.linkedin.com/in/invented-person" }] },
      words: `optional: people, by their profile address, join a campaign; who could not join, and why (an address that is not a profile is skipped, never sent)${GATED}${KEYLESS}`
    },
    setCampaignStatus: {
      required: false,
      input: z.object({ campaignId: id, status: z.enum(["active", "paused", "stopped"]) }).strict(),
      output: z.union([moved, dryRun]),
      example: { campaignId: "campaign-invented", status: "paused" },
      words: `optional: pause, resume or stop a campaign (stopped is final); a resume sends, so with real sending off it asks nothing and answers dry-run, while a pause or a stop always goes${KEYLESS}`
    },
    setCampaignSchedule: {
      required: false,
      input: z.object({ campaignId: id, schedule: SCHEDULE }).strict(),
      output: moved,
      example: {
        campaignId: "campaign-invented",
        schedule: { timezone: "Europe/Amsterdam", days: ["mon", "tue"], start: "09:00", end: "17:00" }
      },
      words: `optional: the days and hours a campaign sends in from now on, in place of those it had; its status stays, and it sends nothing itself${KEYLESS}`
    },
    findCampaigns: {
      required: false,
      input: z.object({ metadata: z.record(z.string().min(1).max(40), z.string().max(500)) }).strict(),
      output: z
        .object({
          campaigns: z.array(
            z.object({ id, status: z.string().min(1), metadata: z.record(z.string(), z.string()) }).strict()
          )
        })
        .strict(),
      example: { metadata: { sequence: "sequence-invented" } },
      words: `optional: every campaign that keeps each pair of this metadata (none given: every campaign), with its metadata${KEYLESS}`
    },
    readCampaign: {
      required: false,
      input: z.object({ campaignId: id }).strict(),
      output: moved,
      example: { campaignId: "campaign-invented" },
      words: `optional: a campaign's status now, as the service has it${KEYLESS}`
    },
    listPeople: {
      required: false,
      input: z.object({ campaignId: id }).strict(),
      output: z
        .object({
          people: z.array(
            z
              .object({
                id,
                person: z.string().min(1),
                active: z.boolean(),
                done: z.number().int().min(0),
                state: z.enum(["going", "replied", "ended"]),
                reason: z.string().nullable(),
                accepted: z.boolean().optional(),
                joinedAt: isoTime.nullable()
              })
              .strict()
          )
        })
        .strict(),
      example: { campaignId: "campaign-invented" },
      words: `optional: every person of a campaign, every page, and where each stands (active: still in its steps); unavailable rather than a part of them${KEYLESS}`
    },
    setDailyLimits: {
      required: false,
      input: z
        .object({ accountId: id, invitations: z.number().int().min(0), messages: z.number().int().min(0) })
        .strict(),
      output: z.object({ invitations: z.number().int().min(0), messages: z.number().int().min(0) }).strict(),
      example: { accountId: "account-invented", invitations: 20, messages: 40 },
      words: `optional: the most invitations and messages an account sends a day; only what differs is changed, and the answer is what is in force (the service may keep a lower most); it sends nothing${KEYLESS}`
    },
    restsUntil: {
      required: false,
      input: z.object({ accountId: id }).strict(),
      output: z.object({ until: isoTime.nullable() }).strict(),
      example: { accountId: "account-invented" },
      words: `optional: until when the network limits an account, so that each send from it waits; null when it is not limited${KEYLESS}`
    },
    removePerson: {
      required: false,
      input: z.object({ campaignId: id, personId: id }).strict(),
      output: moved,
      example: { campaignId: "campaign-invented", personId: "enrolment-invented" },
      words: `optional: one person out of a campaign, with their waiting step cancelled${KEYLESS}`
    }
  }
});
export default spec;

/** What a function is asked: MessagingInput<"send">. */
export type MessagingInput<K extends keyof typeof spec.functions> = z.infer<(typeof spec)["functions"][K]["input"]>;
export type Thread = z.infer<typeof thread>;
export type Event = z.infer<typeof event>;

export type AnyMessaging = import("./_shapes.ts").ConnectorOf<typeof spec>;
/** The functions of a service that runs campaigns itself, and of one that signs members in: a connector has all of a group, or none. */
export type CampaignPart =
  | "ensureClient"
  | "ensureRole"
  | "startCampaign"
  | "addPeople"
  | "setCampaignStatus"
  | "removePerson"
  | "findCampaigns"
  | "readCampaign"
  | "listPeople";
export type SignInPart = "signInLink" | "readSignInLink";
export type AllOrNone<K extends keyof AnyMessaging> = { [P in K]?: undefined } | Required<Pick<AnyMessaging, K>>;
export type MessagingConnector = Omit<AnyMessaging, CampaignPart | SignInPart> &
  AllOrNone<CampaignPart> &
  AllOrNone<SignInPart>;
