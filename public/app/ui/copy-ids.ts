/* The ids of the CRM copy as a screen meets them: a kind, ":" and the number the CRM gives, which holds letters in some CRMs. The same
   shape as the server's own (server/app/crm-copy/read/requests.ts). */
const CRM_ID = "[A-Za-z0-9_-]{1,40}";
const PERSON = new RegExp(`^(candidate|resource):${CRM_ID}$`);
const REQUEST = new RegExp(`^opportunity:${CRM_ID}$`);
const CLIENT = new RegExp(`^company:${CRM_ID}$`);

/** Someone of an imported file (server/app/usecases/import/add.ts): the copy holds them, and they are in no CRM. */
const OF_A_FILE = /^candidate:file-[0-9a-f]{8}-\d+$/;

export const isFromFile = (id: unknown) => OF_A_FILE.test(String(id));
export const isPersonId = (v: string) => PERSON.test(v);
export const isRequestId = (v: string) => REQUEST.test(v);
export const isClientId = (v: string) => CLIENT.test(v);
