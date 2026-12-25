/* A test connector of kind crm with groups of people (invented data only): the test says which account its key opens and which
   groups it has. Used by group.test.ts only; never named in a settings file. */
import type { CrmConnector, Group } from "../../../../../connectors/contracts/crm.ts";
import { ConnectorError } from "../../../../../connectors/errors.ts";

export const crm: { account: string | undefined; groups: Group[]; fails: ConnectorError | null } = {
  account: "Example Talent",
  groups: [],
  fails: null
};
const none = async () => ({ items: [], next: null });
const nobody = async () => {
  throw new ConnectorError("not-found");
};
export default function create(): CrmConnector {
  return {
    label: "Group CRM (test)",
    connect: { test: async () => ({ state: "connected", ...(crm.account ? { account: crm.account } : {}) }) },
    listNeeds: none,
    getNeed: nobody,
    listPeople: none,
    getPerson: nobody,
    listClients: none,
    groups: async () => {
      if (crm.fails) throw crm.fails;
      return crm.groups;
    }
  };
}
