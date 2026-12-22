/* J9: J1's state with the judged people of the need. The 3 sample chats of the seed left with the chat
   assistant (docs/RENAME-LOG.md). */

import type { Moment } from "../builders/time.ts";
import { journeyBase } from "./common.ts";
import { eliaJudged } from "../builders/judged.ts";

export const build = (now: Moment) => [...journeyBase(now), ...eliaJudged(now)];
