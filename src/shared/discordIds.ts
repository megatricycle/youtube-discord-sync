/**
 * Discord identifies every message with a snowflake: a 64-bit integer whose
 * high bits are a millisecond timestamp. A moment in time therefore converts
 * into a message-id cursor, and `GET /channels/{id}/messages?around=<cursor>`
 * returns the messages surrounding it whether or not a message exists at that
 * exact instant.
 *
 * That is what lets a synced Discord tab jump to an arbitrary point in its
 * history instead of paging back through it one viewport at a time.
 *
 * See https://discord.com/developers/docs/reference#snowflakes
 */

/** Milliseconds between the Unix epoch and Discord's snowflake epoch. */
const DISCORD_EPOCH_MS = 1_420_070_400_000n;

/** Bits holding the per-millisecond sequence, worker id and process id. */
const SNOWFLAKE_TIMESTAMP_SHIFT = 22n;

/**
 * The snowflake a message sent at `timestamp` would carry, or `null` when the
 * timestamp cannot be parsed.
 *
 * The id does not have to name a real message: Discord treats `around` as a
 * positional cursor, so any instant in the channel's range resolves to the
 * messages around it.
 */
export function snowflakeForTimestamp(timestamp: string): string | null {
    const milliseconds = new Date(timestamp).getTime();

    if (!Number.isFinite(milliseconds)) {
        return null;
    }

    const sinceEpoch = BigInt(Math.floor(milliseconds)) - DISCORD_EPOCH_MS;

    // A negative id is not something Discord can seek to, and nothing could
    // have been sent before the epoch in any case.
    if (sinceEpoch < 0n) {
        return null;
    }

    return (sinceEpoch << SNOWFLAKE_TIMESTAMP_SHIFT).toString();
}

/**
 * `/channels/{guild}/{channel}` - the part of a Discord URL that names the
 * channel. Anything after it (a thread, a message id) is not identity.
 *
 * Returns `null` when the URL cannot be parsed, which callers read as "not a
 * match": keeping a tab alive on a URL nobody can read would be a guess.
 *
 * A URL that parses but names no channel falls back to its pathname, so two
 * tabs on the same non-channel page still compare equal.
 */
export function discordChannelKey(url: string): string | null {
    let pathname: string;

    try {
        pathname = new URL(url).pathname;
    } catch {
        return null;
    }

    const match = pathname.match(/^\/channels\/([^/]+)\/([^/]+)/);

    if (!match) {
        return pathname;
    }

    const [, guild, channel] = match;

    if (guild === undefined || channel === undefined) {
        return pathname;
    }

    return `${guild}/${channel}`;
}

/** Whether two URLs name the same Discord channel. */
export function isSameDiscordChannel(a: string, b: string): boolean {
    const key = discordChannelKey(a);

    return key !== null && key === discordChannelKey(b);
}
