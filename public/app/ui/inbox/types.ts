/* The shapes of the Inbox: a conversation (Thread), what a person did to it (Entry, saved in "x.inbox") and the state of the screen. */
import type { WindowLogo } from "../../../../server/connectors/contracts/_shapes.ts";
import type { Need } from "../../../../src/screen-types.ts";
import type { Who } from "../inbox-team.ts";
import type { Message } from "../last-contact.ts";

/** a channel as it is drawn: the service's own logo when it brings one, else the icon */
export type Channel = { name: string; icon: string; logo?: WindowLogo; kind: string };
export type Msg = {
  /** a line that only names the day of the messages under it */
  day?: string;
  /** "them", or who of the team wrote it */
  by?: Who;
  at?: string;
  /** its time, in milliseconds */
  ms?: number;
  t?: string;
  via?: string;
  file?: string[];
  /** it did not go, or not yet, and why */
  note?: string;
  /** written in another language than it is shown in */
  tr?: boolean;
};
export type Draft = { t: string; why: string[][] };
/** one person, one need, one channel, one colleague who holds it */
export type Thread = {
  id: string;
  /** the person, a place in K.P */
  p: number;
  ch: string;
  /** "first" or "app": the person wrote first, or applied */
  kind?: string;
  need: Need | null;
  own: Who | null;
  wait: boolean;
  unread: boolean;
  time: string;
  /** the time of the person's last message, in milliseconds */
  since?: number;
  /** in the sample, which stores no time: how many minutes the person has waited */
  ago?: number;
  msgs: Msg[];
  /** how the messaging service read their last reply, one of its own words */
  meaning?: string | null;
  draft?: Draft;
  why?: string[][];
  /** what to do next, a word about it, and when */
  next: string[];
  /** a stored conversation, not one of the sample */
  real?: boolean;
  /** read from the app's database, where the messaging connection writes */
  srv?: boolean;
  /** on an account of the reader */
  mine?: boolean;
  /** started here, nothing written yet */
  fresh?: boolean;
  lang?: string;
};
/** a conversation started on this page; `who` is the person's own id, `mode` where it was started */
export type Made = {
  id: string;
  p?: number;
  ch: string;
  need: number | null;
  who?: string | null;
  mode?: string;
};
export type StoredMsg = { at?: string; day?: string; t?: string; by?: unknown };
export type LastMessage = {
  at: string;
  direction: string;
  text: string;
  sendMode?: string | null;
  /** what the messaging service said later of one that did not go */
  undelivered?: { state: string; reason: string | null } | null;
};
export type ServerMessage = LastMessage & {
  /** on the reader's own account */
  mine?: boolean;
  /** the member whose account sent it */
  author?: { memberId: string } | null;
};
/** a conversation of GET /api/screens/inbox */
export type ServerThread = {
  kind: string;
  sample?: boolean;
  person: { id: string | number };
  threadId: string;
  connectionId?: string;
  mine?: boolean;
  lastMessage?: LastMessage;
  /** every message of it, read when it is opened, and when that was asked */
  messages?: ServerMessage[];
  readAt?: number;
  /** sent from here since the read */
  sent?: { at: string; text: string }[];
  waiting?: boolean;
  meaning?: string | null;
  product?: string;
  ownedByMe?: boolean;
  owner?: { id: string } | null;
};
export type Reply = { t: string; ch: string; day: string; note: string; on?: string; by?: Who };
export type Entry = {
  unread?: boolean;
  own?: Who | null;
  status?: string;
  /** when it comes back, an ISO time; one stored in words before the time was kept is over */
  snooze?: string | null;
  snoozedAt?: number;
  archived?: boolean;
  need?: number | null;
  person?: number | null;
  replies?: Reply[];
  who?: string | null;
  ch?: string;
  msgs?: StoredMsg[];
  application?: { file?: string[]; via?: string } | null;
  /** the person's last message when it was answered or done: a later one waits on an answer again */
  since?: number;
};
export type InboxDoc = { c: { [id: string]: Entry }; made?: Made[] };
export type Starting = { p: number; ch: string; need: number | null };
/** what is open on the screen */
export type State = {
  /** the state the address asks for */
  state: string;
  /** the open conversation */
  sel: string;
  turn: string;
  need: number | null;
  ch: string;
  /** "none": held by nobody yet */
  who: Who | null;
  q: string;
  /** the people whose conversations are unfolded */
  open: Set<number>;
  /** the conversation whose person was unfolded when it opened: a fold by hand stays */
  unfolded: string;
  prof: boolean;
  /** another conversation of the same person, read beside the open one */
  beside: string | null;
  nt: Starting | null;
  /** "Add to a need" is open, on the need `pick` */
  add: boolean;
  pick: number | null;
  /** the box shows a draft of the AI, and where that one stands: "wait", "ok" or "fail" */
  draft: boolean;
  ai: string | null;
  /** the text in the box of each conversation */
  text: { [id: string]: string };
  /** the drafts that are a sample answer */
  smp: { [id: string]: boolean };
  /** marked done while this page is open */
  done: Set<string>;
  /** the box takes the focus at the next draw */
  focus: boolean;
  sending: boolean;
};
/** the open need an application fits, as the AI step read it */
export type Fit = {
  wait?: boolean;
  fail?: string;
  need?: Need | null;
  score?: number | null;
  reason?: string;
  sample?: boolean;
};

/** what the other screens read of a conversation */
export type InboxLine = {
  id: string;
  /** the person, a place in K.P */
  p: number;
  messages: Message[];
  name: string;
  need: number | null;
  /** the person wrote first, to apply */
  applied: boolean;
  channel: string;
  time: string;
  last: string;
  lastBy: string;
  wait: boolean;
  mine: boolean;
  /** it waits on the reader: theirs, or nobody's yet */
  myTurn: boolean;
  unread: boolean;
  closed: boolean;
};
