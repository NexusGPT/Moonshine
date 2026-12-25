// Moonshine contracts: the screen ids and the fixed API paths.
import { z } from "zod";

/** The screens an answer, an action or a live event may name. */
export const SCREEN_IDS = [
  "connections",
  "connect-signin",
  "inbox",
  "candidate-conversation",
  "team",
  "member",
  "signin"
] as const;
export const screenIdSchema = z.enum(SCREEN_IDS);
export const STREAM_API = "/api/stream";
export const TWIN_API = {
  identities: "/api/test/identities",
  signIn: "/api/test/sign-in",
  reset: "/api/test/reset"
} as const;
