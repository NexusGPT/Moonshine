/* What the calibration is made of: the criteria and people it is given, the answers, and what it says back. */
/** a number for each criterion id */
export type Weights = { [id: string]: number };
export type Criterion = { id: string; name: string; w0: number };
export type Must = { id: string; name: string };
/** what the AI read of a person: 0 to 10 for each criterion it read, and each must-have met or not */
export type Reading = { id: string; scores: Weights; musts?: { [mustId: string]: boolean } };
/** a person as the calibration shows them: what their record holds and the readings with the words they rest on */
export type Profile = Reading & {
  /** the id a review is kept under, when it is another than the one of this list */
  reviewId?: string | number;
  name?: string;
  title?: string;
  place?: string;
  years?: string;
  about?: string;
  roles?: { t?: string; c?: string; y?: string; d?: string }[];
  edu?: string[];
  langs?: string[];
  skills?: string[];
  proof?: { [id: string]: string[] };
  /** the AI has not read this person */
  unread?: boolean;
};
/** an answer on two people: the one to call first, about equal, or cannot tell, with why */
export type Answer = {
  ids: string[];
  best?: string;
  equal?: boolean;
  cannotTell?: boolean;
  /** the criteria that decided it */
  reasons?: string[];
  other?: string;
};
/** an answered pair as a need keeps it: k is "A", "B", "same" or "cannot" */
export type Pair = { a: string; b: string; k: string; reasons?: string[]; other?: string; noReason?: boolean };
/** one choice: the mixes shown, the index chosen, how much it counts */
export type Term = { X: number[][]; c: number; w: number };
export type Quality = { value: number; word: string; gainOfLast: number };
export type Hit = { agree: number; of: number };
export type Result = { weights: Weights; flags: string[]; quality: Quality };
export type Proposal = { id: string; text: string } & (
  | { kind: "weight"; criterion: string; to: number }
  | { kind: "reading" | "unused"; criterion: string }
  | { kind: "must"; times: number }
  | { kind: "new"; reason: string; times: number }
);
export type Summary = {
  before: Weights;
  after: Weights;
  /** how sure each weight is, in words */
  sure: { [id: string]: string };
  hit: Hit;
  proposals: Proposal[];
  checks: string[];
  /** the answers are no better than chance: the learned weights are not proposed */
  chance: boolean;
};
export type Applied = { weights: Weights; criteria: Criterion[] };
/** one person judged alone */
export type Review = { id: string; label: string; verdict: string; reasons: string[]; note: string };
/** where the calibration stands, for the screen that holds it: "end" once there is nothing left to answer */
export type Stand = { step: "empty" | "review" | "choose" | "why" | "changed" | "end"; used?: boolean };
export type Config = {
  people: Profile[];
  criteria: Criterion[];
  musts: Must[];
  /** the pairs answered before */
  saved?: Pair[];
  reviews?: Review[];
  /** how many of the reviews an accepted suggestion already used */
  applied?: number;
  /** each answer on a pair, and the end card's weights (`applied`) */
  onSave?: (list: Pair[], weights: Weights, applied?: Applied) => void;
  onReview?: (records: Review[], weights: Weights | null) => void;
  onLater?: () => void;
};
