/* HubSpot's contact lists: what an agency can copy instead of all its contacts (groups() and listPeople({ group }) of the contract).
     the lists       POST /crm/lists/<v>/search { objectTypeId, listIds, processingTypes, additionalProperties, offset, count }
                     HubSpot asks for each of these fields. The size comes as the text additionalProperties.hs_list_size
     one list        GET /crm/lists/<v>/<listId>, before its first page
     its members     GET /crm/lists/<v>/<listId>/memberships?limit=&after=, in the order of the record numbers: nobody comes twice, and
                     someone added behind the reader comes with the next copy
     their contacts  POST /crm/objects/<v>/contacts/batch/read, one call a page
   Both POST only read. */

import { z } from "zod";
import { ConnectorError } from "../../../server/connectors/errors.ts";
import type { Group } from "../../../server/connectors/contracts/crm.ts";
import type { Hs, Mark } from "./index.ts";

/** The permission of the three calls on lists. Copying all contacts does without it. */
const LISTS_SCOPE = "crm.lists.read";
const CONTACT = "0-1"; /* HubSpot's number for the type of a contact */
const COUNT = 500; /* the most lists HubSpot gives in one answer */

const number = z.union([z.string().min(1), z.number()]).transform(String);
const listShape = z.object({ processingStatus: z.string().nullish(), deletedAt: z.string().nullish() });
const listsPage = z.object({
  lists: z.array(
    listShape.extend({
      listId: number,
      name: z.string().nullish(),
      additionalProperties: z.object({ hs_list_size: z.unknown().optional() }).nullish()
    })
  ),
  hasMore: z.boolean().optional()
});
const membersPage = z.object({
  results: z.array(z.object({ recordId: number })),
  paging: z.object({ next: z.object({ after: z.string().optional() }).nullish() }).nullish()
});

type Call = (
  method: string,
  route: string,
  given: { query?: { [name: string]: string | number | undefined }; body?: object; mark?: Mark; scope: string }
) => Promise<Hs>;

/** The answer in the shape read here, or "invalid": a list half understood would remove people. */
function read<S extends z.ZodType>(shape: S, answer: unknown): z.output<S> {
  const r = shape.safeParse(answer);
  if (!r.success) throw new ConnectorError("invalid", "HubSpot answered its lists in another shape");
  return r.data;
}
const sizeOf = (size: unknown) => (/^\d{1,9}$/.test(String(size)) ? Number(size) : null);

export function hubspotLists({
  call,
  version,
  contacts,
  contactsScope
}: {
  call: Call;
  version: string;
  /** the address of the contacts */
  contacts: string;
  contactsScope: string;
}) {
  const LISTS = `/crm/lists/${version}`;
  const scope = LISTS_SCOPE;
  return {
    /** Every contact list of the account, by name. */
    async all(): Promise<Group[]> {
      const groups: Group[] = [];
      for (let offset = 0; ; ) {
        const { lists, hasMore } = read(
          listsPage,
          await call("POST", `${LISTS}/search`, {
            body: {
              objectTypeId: CONTACT,
              listIds: [],
              processingTypes: [],
              additionalProperties: ["hs_list_size"],
              offset,
              count: COUNT
            },
            mark: { after: offset ? String(offset) : undefined },
            scope
          })
        );
        for (const { listId, name, deletedAt, additionalProperties } of lists)
          if (!deletedAt)
            groups.push({
              id: listId,
              label: name?.trim() || `List ${listId}`,
              people: sizeOf(additionalProperties?.hs_list_size)
            });
        offset += lists.length;
        if (!hasMore || !lists.length) return groups.sort((a, b) => a.label.localeCompare(b.label));
      }
    },

    /** One page of the contacts of a list, and where the next one starts. */
    async people(id: string, { after, limit, properties }: { after?: string; limit: number; properties: string }) {
      const list = `${LISTS}/${encodeURIComponent(id)}`;
      if (!after) {
        const { processingStatus, deletedAt } = read(
          z.object({ list: listShape }),
          await call("GET", list, { scope })
        ).list;
        if (deletedAt) throw new ConnectorError("not-found", "the list was deleted in HubSpot");
        /* its members are not all there yet: who is missing would be taken for gone */
        if (processingStatus && processingStatus !== "COMPLETE")
          throw new ConnectorError("unavailable", "HubSpot is still building the list");
      }
      const { results, paging } = read(
        membersPage,
        await call("GET", `${list}/memberships`, { query: { limit, after }, mark: { after }, scope })
      );
      const ids = results.map(r => r.recordId);
      const people = ids.length
        ? await call("POST", `${contacts}/batch/read`, {
            body: { properties: properties.split(","), inputs: ids.map(id => ({ id })) },
            mark: { ids },
            scope: contactsScope
          })
        : {};
      return { contacts: people.results ?? [], next: paging?.next?.after ?? null };
    }
  };
}
