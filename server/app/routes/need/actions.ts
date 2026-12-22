/* Actions of the need part: POST /api/actions/<verb>-<record> for the need and criterion records.
   Each: identity, the contract's input check, the use case (one transaction for the write), the event after it. */

import { action } from "./_http.ts";
import { createNeed } from "../../usecases/need/create-need.ts";
import { readNeed } from "../../usecases/need/read-need.ts";
import { addCriterion } from "../../usecases/need/add-criterion.ts";
import { updateCriterion } from "../../usecases/need/update-criterion.ts";
import { removeCriterion } from "../../usecases/need/remove-criterion.ts";

export const routes = [
  { method: "POST", path: "/api/actions/create-need", handler: action("create-need", createNeed) },
  { method: "POST", path: "/api/actions/read-need", handler: action("read-need", readNeed) },
  { method: "POST", path: "/api/actions/add-criterion", handler: action("add-criterion", addCriterion) },
  { method: "POST", path: "/api/actions/update-criterion", handler: action("update-criterion", updateCriterion) },
  { method: "POST", path: "/api/actions/remove-criterion", handler: action("remove-criterion", removeCriterion) }
];
