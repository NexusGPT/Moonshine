/* Route: add or change a member's industry (J12.2). */
import { actionRoute } from "./_action.ts";
import { saveMemberIndustry } from "../../usecases/team/save-member-industry.ts";

export const routes = [actionRoute("save-member-industry", saveMemberIndustry)];
