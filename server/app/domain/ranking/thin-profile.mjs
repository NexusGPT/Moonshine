// The "thin profile" flag: the profile holds nothing on several criteria. It changes no score and no order.
import { THIN_PROFILE_NOT_STATED } from './constants.mjs';

/**
 * In: the person's marks. Computation: count of marks `not stated` >= THIN_PROFILE_NOT_STATED.
 * Out: `{ thin: boolean, notStated: number }`.
 * @param {{ marks: { status: string }[] }} input
 */
export const thinProfile = ({ marks }) => {
  const notStated = marks.filter((m) => m.status === 'not stated').length;
  return { thin: notStated >= THIN_PROFILE_NOT_STATED, notStated };
};
