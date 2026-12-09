/**
 * Converts any thrown value into a safe, user-facing message.
 *
 * Raw database and network errors describe table names, columns, constraints and
 * access rules. Showing them to a visitor hands an attacker a map of the system,
 * so the real detail is written to the browser console for developers while the
 * person using the app sees a plain sentence they can act on.
 */
export function safeErrorMessage(err: unknown, fallback = 'Something went wrong. Please try again.'): string {
  if (err instanceof Error) {
    console.error('[app error]', err.message, err);
  } else {
    console.error('[app error]', err);
  }
  return fallback;
}
