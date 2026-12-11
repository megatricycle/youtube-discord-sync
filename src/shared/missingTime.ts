/**
 * Below this much difference, a broadcast window and the VOD's duration are
 * treated as describing the same contiguous recording.
 *
 * Encoders connect late and disconnect early, so a few seconds of slack is
 * normal; a real cut is minutes. Erring high is deliberate: a warning that
 * shows up on every healthy VOD is worse than missing a sub-minute trim.
 */
export const MISSING_TIME_TOLERANCE_SECONDS = 60;

/**
 * How much of a livestream is absent from its VOD, in seconds, or `null` when
 * that cannot be known or does not matter.
 *
 * A finished livestream's metadata spans the whole broadcast, while the VOD's
 * duration covers only what was kept, so the difference is exactly the amount
 * that was trimmed away. The mapping from playback to wall clock assumes the
 * two are equal, which is why anything above the tolerance means the sync will
 * drift once playback passes a cut.
 *
 * Returns `null` for:
 * - premieres, whose `startDate` is the *scheduled* time rather than the first
 *   frame, so the difference is a normal offset and not a cut;
 * - an unknown duration (`NaN`/`Infinity` while the player is still loading),
 *   which must never be reported as "nothing is missing";
 * - differences at or below the tolerance, and negative ones (a VOD cannot be
 *   longer than its broadcast window).
 */
export function missingTimeSeconds(
    broadcastSeconds: number,
    durationSeconds: number | null,
    isPremiere: boolean,
): number | null {
    if (isPremiere) {
        return null;
    }

    if (!Number.isFinite(broadcastSeconds) || broadcastSeconds <= 0) {
        return null;
    }

    if (
        durationSeconds === null ||
        !Number.isFinite(durationSeconds) ||
        durationSeconds <= 0
    ) {
        return null;
    }

    const missing = Math.round(broadcastSeconds - durationSeconds);

    return missing > MISSING_TIME_TOLERANCE_SECONDS ? missing : null;
}

/**
 * A compact duration for the popup, e.g. `45s`, `12m 34s`, `1h 2m`.
 *
 * Seconds are dropped once hours are involved: the point is to tell the user
 * that the timeline is broken, not to be exact to the second.
 */
export function formatMissingTime(seconds: number): string {
    const total = Math.max(0, Math.round(seconds));
    const hours = Math.floor(total / 3600);
    const minutes = Math.floor((total % 3600) / 60);
    const remainder = total % 60;

    if (hours > 0) {
        return minutes > 0 ? `${hours}h ${minutes}m` : `${hours}h`;
    }

    if (minutes > 0) {
        return remainder > 0 ? `${minutes}m ${remainder}s` : `${minutes}m`;
    }

    return `${remainder}s`;
}
