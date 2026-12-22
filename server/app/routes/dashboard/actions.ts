/* The five actions of Dashboard A "Flow". Thin: one use case each.
   POST /api/actions/save-dashboard-tile · remove-dashboard-tile · start-review-session
        · end-review-session · save-team-decision */

import { saveDashboardTile } from "../../usecases/dashboard/save-dashboard-tile.ts";
import { removeDashboardTile } from "../../usecases/dashboard/remove-dashboard-tile.ts";
import { startReviewSession } from "../../usecases/dashboard/start-review-session.ts";
import { endReviewSession } from "../../usecases/dashboard/end-review-session.ts";
import { saveTeamDecision } from "../../usecases/dashboard/save-team-decision.ts";
import { actionRoute } from "./_action.ts";

export const routes = [
  actionRoute("save-dashboard-tile", saveDashboardTile),
  actionRoute("remove-dashboard-tile", removeDashboardTile),
  actionRoute("start-review-session", startReviewSession),
  actionRoute("end-review-session", endReviewSession),
  actionRoute("save-team-decision", saveTeamDecision)
];
