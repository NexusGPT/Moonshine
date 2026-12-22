/* A refusal of a campaign read or action, turned into the contract's error shape by the route. */
export class CampaignRefusal extends Error {
  code: import("../../router.ts").ErrorCode;
  field: string | null;
  constructor(code: import("../../router.ts").ErrorCode, message: string, field: string | null = null) {
    super(message);
    this.name = "CampaignRefusal";
    this.code = code;
    this.field = field;
  }
}

/** Signed choice 9: everyone reads every team's campaigns; only its members edit one. */
export const NOT_YOUR_CAMPAIGN = "only the members of this campaign can change it";
