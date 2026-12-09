/* Route: remind a member of the partner's team (J12.6, J27.3). */
import { actionRoute } from "./_action.mjs";
import { remindAlert } from "../../usecases/team/remind-alert.mjs";

export const routes = [actionRoute("remind-alert", remindAlert)];
