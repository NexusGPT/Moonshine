/* Route: add a rule of contact (J12.7, J16.5). */
import { actionRoute } from "./_action.ts";
import { addRuleOfContact } from "../../usecases/team/add-rule-of-contact.ts";

export const routes = [actionRoute("add-rule-of-contact", addRuleOfContact)];
