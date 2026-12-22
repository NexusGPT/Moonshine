/* A refusal of a campaign read or action, turned into the contract's error shape by the route. */
export class CampaignRefusal extends Error {
  /** @param {import("../../router.mjs").ErrorCode} code @param {string} message @param {string | null} [field] */
  constructor(code, message, field = null) {
    super(message);
    this.name = "CampaignRefusal";
    this.code = code;
    this.field = field;
  }
}

/** Signed choice 9: everyone reads every team's campaigns; only its members edit one. */
export const NOT_YOUR_CAMPAIGN = "only the members of this campaign can change it";
