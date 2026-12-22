/* Route: remind a member of the partner's team (J12.6, J27.3). */
import { actionRoute } from "./_action.ts";
import { remindAlert } from "../../usecases/team/remind-alert.ts";

export const routes = [actionRoute("remind-alert", remindAlert)];
