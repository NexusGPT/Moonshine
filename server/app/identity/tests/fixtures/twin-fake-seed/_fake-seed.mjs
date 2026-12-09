/* Invented data: no real person or company. */
/* A fake seed module: loadState records the state it was asked for. */

export const calls = [];

export async function loadState(name) {
  calls.push(name);
}
