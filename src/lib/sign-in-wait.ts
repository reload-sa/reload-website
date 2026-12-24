/**
 * The sign-in service refuses with the same code when one address asks twice
 * within a minute and when all e-mails of the hour are sent. Only its sentence
 * tells the two apart: "... you can only request this after 42 seconds."
 * Returns those seconds, at least 1 (the last second reads "after 0 seconds"),
 * or 0 for anything else.
 */
export function secondsToWait(error: { message?: string }): number {
  const said = /after (\d+) seconds?/.exec(error.message ?? "");
  return said ? Math.max(1, Number(said[1])) : 0;
}
