/* J9: J1's state with the judged people of the need. The 3 sample chats of the seed left with the chat
   assistant (docs/RENAME-LOG.md). */

import { journeyBase } from "./common.mjs";
import { eliaJudged } from "../builders/judged.mjs";

export const build = (now) => [...journeyBase(now), ...eliaJudged(now)];
