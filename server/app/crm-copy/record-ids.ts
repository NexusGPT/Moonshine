/* The ids of the records of a CRM, as the contract allows them (src/contracts/crm-connector.ts): 1 to 40 letters, digits, "_" or "-".
   A CRM may number its records or name them ("003INVENTED0000001"), so nothing here asks for digits only. */

export const RECORD = /^[A-Za-z0-9_-]{1,40}$/;
export const NEED = /^opportunity:([A-Za-z0-9_-]{1,40})$/;
export const CLIENT = /^company:([A-Za-z0-9_-]{1,40})$/;
export const PERSON = /^(candidate|resource):[A-Za-z0-9_-]{1,40}$/;
/** Two people who look the same: the person of the copy, "~" and the hash of an address. */
export const PAIR = /^((?:candidate|resource):[A-Za-z0-9_-]{1,40})~([0-9a-f]{24})$/;
