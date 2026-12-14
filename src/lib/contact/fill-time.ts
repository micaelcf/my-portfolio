// Fill-time window of the contact token (Q14), shared by the server check and the form.

/** Faster than a human can write a message: treated as a bot. */
export const MIN_FILL_MS = 3_000;
/** Older than this the token could be a replay: treated as a bot. */
export const MAX_FILL_MS = 2 * 60 * 60 * 1000;
