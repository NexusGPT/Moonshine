/* Routes: the client list of the partner's unit (signed choice 4): add, edit, remove (a state change). */
import { actionRoute } from "./_action.ts";
import { addClient } from "../../usecases/team/add-client.ts";
import { updateClient } from "../../usecases/team/update-client.ts";
import { removeClient } from "../../usecases/team/remove-client.ts";

export const routes = [
  actionRoute("add-client", addClient),
  actionRoute("update-client", updateClient),
  actionRoute("remove-client", removeClient)
];
