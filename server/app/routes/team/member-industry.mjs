/* Route: add or change a member's industry (J12.2). */
import { actionRoute } from "./_action.mjs";
import { saveMemberIndustry } from "../../usecases/team/save-member-industry.mjs";

export const routes = [actionRoute("save-member-industry", saveMemberIndustry)];
