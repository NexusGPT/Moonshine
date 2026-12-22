/* Route: move a member to another team from an effective date (J12.3). */
import { actionRoute } from "./_action.ts";
import { moveMembership } from "../../usecases/team/move-membership.ts";

export const routes = [actionRoute("move-membership", moveMembership)];
