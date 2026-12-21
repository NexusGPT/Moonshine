/* The Inbox use cases: one file each. Other parts import from here (api-outreach: contactBlock). */
export { receiveMessage, incomingMessageSchema, InboxError, refusalOf } from "./receive-message.mjs";
export { takeApplication } from "./take-application.mjs";
export { takeThread } from "./take-thread.mjs";
export { closeThread } from "./close-thread.mjs";
export { readInbox } from "./read-inbox.mjs";
export { readThread } from "./read-thread.mjs";
export { readConversation } from "./read-conversation.mjs";
export { contactState, contactBlock, addMonths } from "./contact-rule.mjs";
export { seniorityFor } from "./seniority.mjs";
export { readLimits } from "./limits.mjs";
export * from "./constants.mjs";
