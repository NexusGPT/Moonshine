/* Route: add a rule of contact (J12.7, J16.5). */
import { actionRoute } from "./_action.mjs";
import { addRuleOfContact } from "../../usecases/team/add-rule-of-contact.mjs";

export const routes = [actionRoute("add-rule-of-contact", addRuleOfContact)];
