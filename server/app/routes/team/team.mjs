/* Route: create a team (J12.10). */
import { actionRoute } from "./_action.mjs";
import { createTeam } from "../../usecases/team/create-team.mjs";

export const routes = [actionRoute("create-team", createTeam)];
