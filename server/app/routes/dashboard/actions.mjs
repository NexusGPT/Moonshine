/* The five actions of Dashboard A "Flow". Thin: one use case each.
   POST /api/actions/save-dashboard-tile · remove-dashboard-tile · start-review-session
        · end-review-session · save-team-decision */

import { saveDashboardTile } from "../../usecases/dashboard/save-dashboard-tile.mjs";
import { removeDashboardTile } from "../../usecases/dashboard/remove-dashboard-tile.mjs";
import { startReviewSession } from "../../usecases/dashboard/start-review-session.mjs";
import { endReviewSession } from "../../usecases/dashboard/end-review-session.mjs";
import { saveTeamDecision } from "../../usecases/dashboard/save-team-decision.mjs";
import { actionRoute } from "./_action.mjs";

export const routes = [
  actionRoute("save-dashboard-tile", saveDashboardTile),
  actionRoute("remove-dashboard-tile", removeDashboardTile),
  actionRoute("start-review-session", startReviewSession),
  actionRoute("end-review-session", endReviewSession),
  actionRoute("save-team-decision", saveTeamDecision),
];
