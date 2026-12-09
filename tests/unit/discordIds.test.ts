import { describe, expect, it } from 'vitest';
import {
    discordChannelKey,
    isSameDiscordChannel,
    snowflakeForTimestamp,
} from '../../src/shared/discordIds';

/** Reads a snowflake back the way Discord defines it. */
function timestampOf(snowflake: string): number {
    return Number((BigInt(snowflake) >> 22n) + 1_420_070_400_000n);
}

describe('snowflakeForTimestamp', () => {
    it('matches the id the live client accepted for a 2023-05-14 jump', () => {
        // Recorded from a real channel: the extension navigated with this id and
        // the client landed on the matching messages. It also pins the epoch -
        // a wrong epoch would shift every value produced here.
        expect(snowflakeForTimestamp('2023-05-14T00:00:00Z')).toBe(
            '1107094929408000000',
        );
    });

    it('round-trips through the snowflake timestamp', () => {
        for (const timestamp of [
            '2017-06-30T12:34:56.789Z',
            '2023-10-29T09:00:00Z',
            '2026-12-09T00:00:00Z',
        ]) {
            const snowflake = snowflakeForTimestamp(timestamp);

            expect(snowflake).not.toBeNull();
            expect(timestampOf(snowflake as string)).toBe(
                new Date(timestamp).getTime(),
            );
        }
    });

    it('orders later instants after earlier ones', () => {
        const earlier = snowflakeForTimestamp('2023-01-01T00:00:00Z');
        const later = snowflakeForTimestamp('2023-01-01T00:00:01Z');

        expect(BigInt(earlier as string)).toBeLessThan(BigInt(later as string));
    });

    it('returns null for an unparseable timestamp', () => {
        expect(snowflakeForTimestamp('not a date')).toBeNull();
    });

    it('returns null before the Discord epoch', () => {
        expect(snowflakeForTimestamp('2014-12-31T23:59:59Z')).toBeNull();
    });
});

describe('discordChannelKey', () => {
    it('drops the message segment', () => {
        expect(
            discordChannelKey(
                'https://discord.com/channels/1/2/1107094929408000000',
            ),
        ).toBe('1/2');
        expect(discordChannelKey('https://discord.com/channels/1/2')).toBe(
            '1/2',
        );
    });

    it('drops a thread segment', () => {
        expect(discordChannelKey('https://discord.com/channels/1/2/3')).toBe(
            '1/2',
        );
    });

    it('falls back to the pathname for a non-channel page', () => {
        expect(discordChannelKey('https://discord.com/channels/@me')).toBe(
            '/channels/@me',
        );
    });

    it('returns null for an unparseable URL', () => {
        expect(discordChannelKey('not a url')).toBeNull();
    });
});

describe('isSameDiscordChannel', () => {
    it('treats a message deep-link as the same channel', () => {
        expect(
            isSameDiscordChannel(
                'https://discord.com/channels/1/2',
                'https://discord.com/channels/1/2/1107094929408000000',
            ),
        ).toBe(true);
    });

    it('separates two channels of the same guild', () => {
        expect(
            isSameDiscordChannel(
                'https://discord.com/channels/1/2',
                'https://discord.com/channels/1/3',
            ),
        ).toBe(false);
    });

    it('never matches an unreadable URL', () => {
        expect(isSameDiscordChannel('not a url', 'not a url')).toBe(false);
    });
});
