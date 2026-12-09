/** Limits the browser shares with the server, so what is typed is never refused for length alone. */

/** The longest search text. The server refuses more (it cannot search a pattern that long). */
export const MAX_SEARCH_LENGTH = 200

/** The last page number worth asking for. */
export const MAX_PAGE = 1_000_000
