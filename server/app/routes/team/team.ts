/* Route: create a team (J12.10). */
import { actionRoute } from "./_action.ts";
import { createTeam } from "../../usecases/team/create-team.ts";

export const routes = [actionRoute("create-team", createTeam)];
