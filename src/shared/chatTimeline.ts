/**
 * The index of the latest message sent at or before `timestamp`.
 *
 * Discord's message list is virtualized, so "all the messages" means "all the
 * messages currently rendered". Callers supply those in document order, which
 * is chronological — that is what makes the last match the latest one.
 *
 * A message whose `datetime` cannot be parsed never matches.
 */
export function latestMessageIndexAtOrBefore(
    datetimes: readonly (string | null)[],
    timestamp: string,
): number | null {
    const threshold = new Date(timestamp).getTime();
    let latestIndex: number | null = null;

    for (const [index, datetime] of datetimes.entries()) {
        if (datetime === null) {
            continue;
        }

        if (new Date(datetime).getTime() <= threshold) {
            latestIndex = index;
        }
    }

    return latestIndex;
}
