import { describe, expect, it } from 'vitest';
import {
    MISSING_TIME_TOLERANCE_SECONDS,
    formatMissingTime,
    missingTimeSeconds,
} from '../../src/shared/missingTime';

describe('missingTimeSeconds', () => {
    it('reports a trimmed livestream as the difference', () => {
        // A 1-hour broadcast kept as 50 minutes has 10 minutes cut out.
        expect(missingTimeSeconds(3600, 3000, false)).toBe(600);
    });

    it('stays silent when the broadcast and the VOD agree', () => {
        expect(missingTimeSeconds(3600, 3600, false)).toBeNull();
    });

    it('tolerates the slack of an encoder connecting and disconnecting', () => {
        expect(missingTimeSeconds(3600, 3595, false)).toBeNull();
        expect(
            missingTimeSeconds(
                3600,
                3600 - MISSING_TIME_TOLERANCE_SECONDS,
                false,
            ),
        ).toBeNull();
    });

    it('reports one second past the tolerance', () => {
        expect(
            missingTimeSeconds(
                3600,
                3600 - MISSING_TIME_TOLERANCE_SECONDS - 1,
                false,
            ),
        ).toBe(MISSING_TIME_TOLERANCE_SECONDS + 1);
    });

    it('ignores a premiere, whose window starts at the scheduled time', () => {
        expect(missingTimeSeconds(3600, 1800, true)).toBeNull();
    });

    it('treats an unknown duration as unknown, not as no cut', () => {
        expect(missingTimeSeconds(3600, null, false)).toBeNull();
        expect(missingTimeSeconds(3600, Number.NaN, false)).toBeNull();
        expect(
            missingTimeSeconds(3600, Number.POSITIVE_INFINITY, false),
        ).toBeNull();
        expect(missingTimeSeconds(3600, 0, false)).toBeNull();
    });

    it('ignores an unusable broadcast window', () => {
        expect(missingTimeSeconds(Number.NaN, 3000, false)).toBeNull();
        expect(missingTimeSeconds(0, 3000, false)).toBeNull();
    });

    it('ignores a VOD longer than its broadcast window', () => {
        expect(missingTimeSeconds(3000, 3600, false)).toBeNull();
    });
});

describe('formatMissingTime', () => {
    it('formats seconds, minutes and hours', () => {
        expect(formatMissingTime(45)).toBe('45s');
        expect(formatMissingTime(600)).toBe('10m');
        expect(formatMissingTime(754)).toBe('12m 34s');
        expect(formatMissingTime(3720)).toBe('1h 2m');
        expect(formatMissingTime(3600)).toBe('1h');
    });

    it('never renders a negative duration', () => {
        expect(formatMissingTime(-30)).toBe('0s');
    });
});
