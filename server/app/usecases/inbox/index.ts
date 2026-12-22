/* The Inbox use cases: one file each. Other parts import from here (api-outreach: contactBlock). */
export { receiveMessage, incomingMessageSchema, InboxError, refusalOf } from "./receive-message.ts";
export { takeApplication } from "./take-application.ts";
export { takeThread } from "./take-thread.ts";
export { closeThread } from "./close-thread.ts";
export { readInbox } from "./read-inbox.ts";
export { readThread } from "./read-thread.ts";
export { readConversation } from "./read-conversation.ts";
export { contactState, contactBlock, addMonths } from "./contact-rule.ts";
export { seniorityFor } from "./seniority.ts";
export { readLimits } from "./limits.ts";
export * from "./constants.ts";
